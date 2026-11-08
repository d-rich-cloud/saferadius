-- Per-device lost-phone response.
-- Access tokens stay valid until jwt_expiry, so revocation deletes that device's
-- auth.sessions row and every client path checks the session still exists.
-- The device secret is stored only as a hash. Push text is a generic check-in.

create or replace function public.caller_session_active()
returns boolean
language sql
stable
security definer
set search_path = auth, public
as $$
  select exists (
    select 1
    from auth.sessions s
    where s.user_id = auth.uid()
      and s.id = nullif(auth.jwt() ->> 'session_id', '')::uuid
      and (s.not_after is null or s.not_after > now())
  );
$$;

create or replace function public.reject_revoked_device()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.role() is distinct from 'authenticated' then
    return;
  end if;
  if not public.caller_session_active() then
    raise exception 'device_revoked';
  end if;
end;
$$;

revoke all on function public.caller_session_active() from public;
revoke all on function public.reject_revoked_device() from public;
grant execute on function public.caller_session_active() to authenticated, service_role;
grant execute on function public.reject_revoked_device() to anon, authenticated, service_role;

create or replace function public.is_team_member(p_team_id uuid, p_user_id uuid default auth.uid())
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if auth.role() = 'authenticated' and not public.caller_session_active() then
    return false;
  end if;
  return exists (
    select 1 from public.team_members
    where team_id = p_team_id and user_id = p_user_id
  );
end;
$$;

create or replace function public.team_role(p_team_id uuid, p_user_id uuid default auth.uid())
returns text
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if auth.role() = 'authenticated' and not public.caller_session_active() then
    return null;
  end if;
  return (
    select role from public.team_members
    where team_id = p_team_id and user_id = p_user_id
    limit 1
  );
end;
$$;

-- Client RPCs bypass RLS, so each one rejects a revoked session itself.
create or replace function public.create_team(p_name text)
returns public.teams
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_team public.teams;
  v_name text := trim(p_name);
begin
  perform public.reject_revoked_device();
  if v_uid is null then
    raise exception 'not_authenticated';
  end if;
  if v_name is null or char_length(v_name) < 1 or char_length(v_name) > 60 then
    raise exception 'invalid_team_name';
  end if;

  insert into public.teams (name, invite_code, invite_code_rotated_at, created_by)
  values (v_name, public.generate_invite_code(), now(), v_uid)
  returning * into v_team;

  insert into public.team_members (team_id, user_id, role)
  values (v_team.id, v_uid, 'owner');

  return v_team;
end;
$$;

create or replace function public.join_team(p_invite_code text)
returns public.teams
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_code text := upper(trim(p_invite_code));
  v_team public.teams;
  v_fails int;
begin
  perform public.reject_revoked_device();
  if v_uid is null then
    raise exception 'not_authenticated';
  end if;

  select count(*) into v_fails
  from public.invite_join_attempts
  where user_id = v_uid
    and success = false
    and created_at > now() - interval '1 hour';

  if v_fails >= 10 then
    raise exception 'invite_rate_limited';
  end if;

  select * into v_team from public.teams where invite_code = v_code;
  if v_team.id is null then
    insert into public.invite_join_attempts (user_id, attempted_code, success)
    values (v_uid, v_code, false);
    raise exception 'invalid_invite_code';
  end if;

  if exists (
    select 1 from public.team_members where team_id = v_team.id and user_id = v_uid
  ) then
    insert into public.invite_join_attempts (user_id, attempted_code, success)
    values (v_uid, v_code, true);
    return v_team;
  end if;

  insert into public.team_members (team_id, user_id, role)
  values (v_team.id, v_uid, 'member');

  insert into public.invite_join_attempts (user_id, attempted_code, success)
  values (v_uid, v_code, true);

  return v_team;
end;
$$;

create or replace function public.leave_team(p_team_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_role text;
  v_others int;
begin
  perform public.reject_revoked_device();
  if v_uid is null then raise exception 'not_authenticated'; end if;
  v_role := public.team_role(p_team_id, v_uid);
  if v_role is null then raise exception 'not_a_member'; end if;

  select count(*) into v_others
  from public.team_members
  where team_id = p_team_id and user_id <> v_uid;

  if v_role = 'owner' and v_others > 0 then
    raise exception 'owner_must_transfer_first';
  end if;

  delete from public.team_locations
  where team_id = p_team_id and user_id = v_uid;

  delete from public.team_members where team_id = p_team_id and user_id = v_uid;

  if v_others = 0 then
    delete from public.teams where id = p_team_id;
  end if;
end;
$$;

create or replace function public.remove_member(p_team_id uuid, p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_actor text;
  v_target text;
begin
  perform public.reject_revoked_device();
  if v_uid is null then raise exception 'not_authenticated'; end if;
  v_actor := public.team_role(p_team_id, v_uid);
  v_target := public.team_role(p_team_id, p_user_id);
  if v_actor is null or v_target is null then raise exception 'not_a_member'; end if;
  if v_actor not in ('owner', 'admin') then raise exception 'forbidden'; end if;
  if p_user_id = v_uid then raise exception 'use_leave_team'; end if;
  if v_target = 'owner' then raise exception 'cannot_remove_owner'; end if;
  if v_actor = 'admin' and v_target = 'admin' then raise exception 'admin_cannot_remove_admin'; end if;

  delete from public.team_locations
  where team_id = p_team_id and user_id = p_user_id;

  delete from public.team_members where team_id = p_team_id and user_id = p_user_id;
end;
$$;

create or replace function public.set_member_role(p_team_id uuid, p_user_id uuid, p_role text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_actor text;
begin
  perform public.reject_revoked_device();
  if v_uid is null then raise exception 'not_authenticated'; end if;
  if p_role not in ('owner', 'admin', 'member') then raise exception 'invalid_role'; end if;
  v_actor := public.team_role(p_team_id, v_uid);
  if v_actor <> 'owner' then raise exception 'owner_only'; end if;
  if not public.is_team_member(p_team_id, p_user_id) then raise exception 'not_a_member'; end if;

  if p_role = 'owner' then
    update public.team_members set role = 'admin'
    where team_id = p_team_id and role = 'owner' and user_id <> p_user_id;
  end if;

  update public.team_members set role = p_role
  where team_id = p_team_id and user_id = p_user_id;

  if not exists (
    select 1 from public.team_members where team_id = p_team_id and role = 'owner'
  ) then
    raise exception 'team_must_have_owner';
  end if;
end;
$$;

create or replace function public.regenerate_invite_code(p_team_id uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_role text;
  v_code text;
begin
  perform public.reject_revoked_device();
  if v_uid is null then raise exception 'not_authenticated'; end if;
  v_role := public.team_role(p_team_id, v_uid);
  if v_role not in ('owner', 'admin') then raise exception 'forbidden'; end if;
  v_code := public.generate_invite_code();
  update public.teams
  set invite_code = v_code, invite_code_rotated_at = now()
  where id = p_team_id;
  return v_code;
end;
$$;

create or replace function public.set_team_asset(p_team_id uuid, p_user_id uuid)
returns public.teams
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_role text;
  v_row public.teams;
begin
  perform public.reject_revoked_device();
  if v_uid is null then
    raise exception 'not_authenticated';
  end if;
  v_role := public.team_role(p_team_id, v_uid);
  if v_role is null then
    raise exception 'not_a_member';
  end if;
  if v_role not in ('owner', 'admin') then
    raise exception 'forbidden';
  end if;
  if p_user_id is not null and public.team_role(p_team_id, p_user_id) is null then
    raise exception 'asset_not_member';
  end if;

  update public.teams
  set asset_user_id = p_user_id
  where id = p_team_id
  returning * into v_row;

  if v_row.id is null then
    raise exception 'team_not_found';
  end if;
  return v_row;
end;
$$;

create or replace function public.send_team_message(
  p_team_id uuid,
  p_body text,
  p_kind text default 'text',
  p_payload jsonb default '{}'::jsonb,
  p_client_id uuid default null
)
returns public.team_messages
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_body text := trim(p_body);
  v_window timestamptz := date_trunc('minute', now());
  v_count int;
  v_msg public.team_messages;
begin
  perform public.reject_revoked_device();
  if v_uid is null then raise exception 'not_authenticated'; end if;
  if not public.is_team_member(p_team_id, v_uid) then raise exception 'not_a_member'; end if;
  if p_kind not in ('text', 'incident_card', 'service_card', 'system') then
    raise exception 'invalid_kind';
  end if;
  if char_length(v_body) < 1 or char_length(v_body) > 2000 then
    raise exception 'invalid_body';
  end if;

  insert into public.team_message_rate (user_id, team_id, window_start, count)
  values (v_uid, p_team_id, v_window, 1)
  on conflict (user_id, team_id, window_start)
  do update set count = public.team_message_rate.count + 1
  returning count into v_count;

  if v_count > 20 then
    raise exception 'message_rate_limited';
  end if;

  if p_client_id is not null then
    select * into v_msg
    from public.team_messages
    where team_id = p_team_id and sender_id = v_uid and client_id = p_client_id
    limit 1;
    if v_msg.id is not null then
      return v_msg;
    end if;
  end if;

  insert into public.team_messages (team_id, sender_id, body, kind, payload, client_id)
  values (p_team_id, v_uid, v_body, p_kind, coalesce(p_payload, '{}'::jsonb), p_client_id)
  returning * into v_msg;

  return v_msg;
end;
$$;

create or replace function public.mark_team_read(p_team_id uuid, p_at timestamptz default now())
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.reject_revoked_device();
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if not public.is_team_member(p_team_id) then raise exception 'not_a_member'; end if;
  insert into public.team_message_reads (team_id, user_id, last_read_at)
  values (p_team_id, auth.uid(), p_at)
  on conflict (team_id, user_id)
  do update set last_read_at = greatest(public.team_message_reads.last_read_at, excluded.last_read_at);
end;
$$;

create or replace function public.upsert_team_location(
  p_team_id uuid,
  p_lat double precision,
  p_lng double precision,
  p_accuracy_m double precision default null,
  p_sharing_until timestamptz default null
)
returns public.team_locations
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_row public.team_locations;
begin
  perform public.reject_revoked_device();
  if v_uid is null then raise exception 'not_authenticated'; end if;
  if not public.is_team_member(p_team_id, v_uid) then raise exception 'not_a_member'; end if;

  insert into public.team_locations (team_id, user_id, latitude, longitude, accuracy_m, updated_at, sharing_until)
  values (p_team_id, v_uid, p_lat, p_lng, p_accuracy_m, now(), p_sharing_until)
  on conflict (team_id, user_id)
  do update set
    latitude = excluded.latitude,
    longitude = excluded.longitude,
    accuracy_m = excluded.accuracy_m,
    updated_at = now(),
    sharing_until = excluded.sharing_until
  returning * into v_row;

  return v_row;
end;
$$;

create or replace function public.clear_team_location(p_team_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.reject_revoked_device();
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  delete from public.team_locations where team_id = p_team_id and user_id = auth.uid();
end;
$$;

-- RLS covers Realtime and table access. Policies that only compared auth.uid()
-- would still accept a not-yet-expired token.
drop policy if exists profiles_select_self_or_teammate on public.profiles;
create policy profiles_select_self_or_teammate on public.profiles
  for select using (
    public.caller_session_active()
    and (
      auth.uid() = id
      or exists (
        select 1
        from public.team_members mine
        join public.team_members theirs on theirs.team_id = mine.team_id
        where mine.user_id = auth.uid()
          and theirs.user_id = profiles.id
      )
    )
  );

drop policy if exists profiles_update_own on public.profiles;
create policy profiles_update_own on public.profiles
  for update using (public.caller_session_active() and auth.uid() = id);

drop policy if exists profiles_upsert_own on public.profiles;
create policy profiles_upsert_own on public.profiles
  for insert with check (public.caller_session_active() and auth.uid() = id);

drop policy if exists teams_select_member on public.teams;
create policy teams_select_member on public.teams
  for select using (
    public.caller_session_active()
    and exists (
      select 1 from public.team_members tm
      where tm.team_id = teams.id and tm.user_id = auth.uid()
    )
  );

drop policy if exists teams_update_admin on public.teams;
create policy teams_update_admin on public.teams
  for update using (
    public.caller_session_active()
    and public.team_role(id) in ('owner', 'admin')
  );

drop policy if exists team_members_select_same_team on public.team_members;
create policy team_members_select_same_team on public.team_members
  for select using (public.caller_session_active() and public.is_team_member(team_id));

drop policy if exists team_members_delete_self_or_admin on public.team_members;
create policy team_members_delete_self_or_admin on public.team_members
  for delete using (
    public.caller_session_active()
    and (
      auth.uid() = user_id
      or public.team_role(team_id) in ('owner', 'admin')
    )
  );

drop policy if exists team_messages_select_member on public.team_messages;
create policy team_messages_select_member on public.team_messages
  for select using (public.caller_session_active() and public.is_team_member(team_id));

drop policy if exists team_messages_insert_self on public.team_messages;
create policy team_messages_insert_self on public.team_messages
  for insert with check (
    public.caller_session_active()
    and auth.uid() = sender_id
    and public.is_team_member(team_id)
    and char_length(trim(body)) between 1 and 2000
  );

drop policy if exists team_messages_update_soft_delete on public.team_messages;
create policy team_messages_update_soft_delete on public.team_messages
  for update using (
    public.caller_session_active()
    and (
      (auth.uid() = sender_id and public.is_team_member(team_id))
      or public.team_role(team_id) in ('owner', 'admin')
    )
  );

drop policy if exists team_message_reads_select_own on public.team_message_reads;
create policy team_message_reads_select_own on public.team_message_reads
  for select using (
    public.caller_session_active() and auth.uid() = user_id and public.is_team_member(team_id)
  );

drop policy if exists team_message_reads_upsert_own on public.team_message_reads;
create policy team_message_reads_upsert_own on public.team_message_reads
  for insert with check (
    public.caller_session_active() and auth.uid() = user_id and public.is_team_member(team_id)
  );

drop policy if exists team_message_reads_update_own on public.team_message_reads;
create policy team_message_reads_update_own on public.team_message_reads
  for update using (
    public.caller_session_active() and auth.uid() = user_id and public.is_team_member(team_id)
  );

drop policy if exists team_locations_select_member on public.team_locations;
create policy team_locations_select_member on public.team_locations
  for select using (public.caller_session_active() and public.is_team_member(team_id));

drop policy if exists team_locations_upsert_own on public.team_locations;
create policy team_locations_upsert_own on public.team_locations
  for insert with check (
    public.caller_session_active() and auth.uid() = user_id and public.is_team_member(team_id)
  );

drop policy if exists team_locations_update_own on public.team_locations;
create policy team_locations_update_own on public.team_locations
  for update using (
    public.caller_session_active() and auth.uid() = user_id and public.is_team_member(team_id)
  );

drop policy if exists team_locations_delete_own on public.team_locations;
create policy team_locations_delete_own on public.team_locations
  for delete using (public.caller_session_active() and auth.uid() = user_id);

drop policy if exists team_reports_select_member on public.team_reports;
create policy team_reports_select_member on public.team_reports
  for select using (
    public.caller_session_active()
    and exists (
      select 1 from public.team_members tm
      where tm.team_id = team_reports.team_id and tm.user_id = auth.uid()
    )
  );

drop policy if exists team_reports_insert_member on public.team_reports;
create policy team_reports_insert_member on public.team_reports
  for insert with check (
    public.caller_session_active()
    and auth.uid() = user_id
    and exists (
      select 1 from public.team_members tm
      where tm.team_id = team_reports.team_id and tm.user_id = auth.uid()
    )
    and char_length(note) <= 500
  );

drop policy if exists team_reports_update_author_or_admin on public.team_reports;
create policy team_reports_update_author_or_admin on public.team_reports
  for update using (
    public.caller_session_active()
    and (
      auth.uid() = user_id
      or exists (
        select 1 from public.team_members tm
        where tm.team_id = team_reports.team_id
          and tm.user_id = auth.uid()
          and tm.role in ('owner', 'admin')
      )
    )
  );

drop policy if exists team_reports_delete_author_or_admin on public.team_reports;
create policy team_reports_delete_author_or_admin on public.team_reports
  for delete using (
    public.caller_session_active()
    and (
      auth.uid() = user_id
      or exists (
        select 1 from public.team_members tm
        where tm.team_id = team_reports.team_id
          and tm.user_id = auth.uid()
          and tm.role in ('owner', 'admin')
      )
    )
  );

drop policy if exists push_tokens_select_own on public.push_tokens;
create policy push_tokens_select_own on public.push_tokens
  for select using (public.caller_session_active() and auth.uid() = user_id);
drop policy if exists push_tokens_insert_own on public.push_tokens;
create policy push_tokens_insert_own on public.push_tokens
  for insert with check (public.caller_session_active() and auth.uid() = user_id);
drop policy if exists push_tokens_update_own on public.push_tokens;
create policy push_tokens_update_own on public.push_tokens
  for update using (public.caller_session_active() and auth.uid() = user_id);
drop policy if exists push_tokens_delete_own on public.push_tokens;
create policy push_tokens_delete_own on public.push_tokens
  for delete using (public.caller_session_active() and auth.uid() = user_id);

drop policy if exists notification_settings_own on public.notification_settings;
create policy notification_settings_own on public.notification_settings
  for all using (public.caller_session_active() and auth.uid() = user_id)
  with check (public.caller_session_active() and auth.uid() = user_id);

drop policy if exists avatars_read_authenticated on storage.objects;
create policy avatars_read_authenticated on storage.objects
  for select using (
    bucket_id = 'avatars'
    and auth.role() = 'authenticated'
    and public.caller_session_active()
  );
drop policy if exists avatars_insert_own_folder on storage.objects;
create policy avatars_insert_own_folder on storage.objects
  for insert with check (
    bucket_id = 'avatars'
    and auth.uid()::text = (storage.foldername(name))[1]
    and public.caller_session_active()
  );
drop policy if exists avatars_update_own_folder on storage.objects;
create policy avatars_update_own_folder on storage.objects
  for update using (
    bucket_id = 'avatars'
    and auth.uid()::text = (storage.foldername(name))[1]
    and public.caller_session_active()
  );
drop policy if exists avatars_delete_own_folder on storage.objects;
create policy avatars_delete_own_folder on storage.objects
  for delete using (
    bucket_id = 'avatars'
    and auth.uid()::text = (storage.foldername(name))[1]
    and public.caller_session_active()
  );

create table if not exists public.user_devices (
  id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  session_id uuid not null,
  secret_hash text not null,
  platform text not null check (platform in ('ios', 'android')),
  label text,
  push_token text,
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.device_clear_requests (
  id uuid primary key default gen_random_uuid(),
  device_id uuid not null references public.user_devices (id) on delete cascade,
  team_id uuid not null references public.teams (id) on delete cascade,
  actor_user_id uuid not null,
  target_user_id uuid not null,
  status text not null check (status in ('pending', 'acknowledged')),
  created_at timestamptz not null default now(),
  acknowledged_at timestamptz
);

create unique index if not exists device_clear_one_pending
  on public.device_clear_requests (device_id)
  where status = 'pending';

create table if not exists public.device_access_audit (
  id uuid primary key default gen_random_uuid(),
  actor_user_id uuid,
  target_user_id uuid not null,
  device_id uuid not null,
  team_id uuid,
  status text not null check (status in ('revoked', 'acknowledged')),
  created_at timestamptz not null default now()
);

create table if not exists public.device_secret_failures (
  device_id uuid not null,
  failed_at timestamptz not null default now()
);

alter table public.user_devices enable row level security;
alter table public.device_clear_requests enable row level security;
alter table public.device_access_audit enable row level security;
alter table public.device_secret_failures enable row level security;

revoke all on public.user_devices from public, anon, authenticated;
revoke all on public.device_clear_requests from public, anon, authenticated;
revoke all on public.device_access_audit from public, anon, authenticated;
revoke all on public.device_secret_failures from public, anon, authenticated;

create or replace function public.device_secret_hash(p_secret text)
returns text
language sql
immutable
set search_path = extensions, public
as $$
  select encode(extensions.digest(p_secret, 'sha256'), 'hex');
$$;

revoke all on function public.device_secret_hash(text) from public;

create or replace function public.register_device(
  p_install_id uuid,
  p_secret text,
  p_platform text,
  p_label text,
  p_push_token text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_session uuid := nullif(auth.jwt() ->> 'session_id', '')::uuid;
  v_hash text;
  v_existing public.user_devices;
begin
  perform public.reject_revoked_device();
  if v_uid is null or v_session is null then
    raise exception 'not_authenticated';
  end if;
  if p_platform not in ('ios', 'android') then
    raise exception 'invalid_platform';
  end if;
  if p_secret is null or char_length(p_secret) < 32 then
    raise exception 'invalid_device_secret';
  end if;
  v_hash := public.device_secret_hash(p_secret);

  select * into v_existing from public.user_devices where id = p_install_id;
  if found then
    if exists (
      select 1 from public.device_clear_requests
      where device_id = p_install_id and status = 'pending'
    ) then
      raise exception 'device_clear_pending';
    end if;
    if v_existing.user_id <> v_uid and v_existing.revoked_at is null then
      raise exception 'install_in_use';
    end if;
    update public.user_devices
    set user_id = v_uid,
        session_id = v_session,
        secret_hash = v_hash,
        platform = p_platform,
        label = left(nullif(trim(p_label), ''), 40),
        push_token = coalesce(p_push_token, push_token),
        revoked_at = null,
        updated_at = now()
    where id = p_install_id;
    return p_install_id;
  end if;

  insert into public.user_devices (
    id, user_id, session_id, secret_hash, platform, label, push_token
  )
  values (
    p_install_id, v_uid, v_session, v_hash, p_platform,
    left(nullif(trim(p_label), ''), 40), p_push_token
  );
  return p_install_id;
end;
$$;

create or replace function public.list_team_devices(p_team_id uuid)
returns table (
  id uuid,
  user_id uuid,
  platform text,
  label text,
  created_at timestamptz
)
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.reject_revoked_device();
  if public.team_role(p_team_id) is null
     or public.team_role(p_team_id) not in ('owner', 'admin') then
    raise exception 'forbidden';
  end if;
  return query
  select d.id, d.user_id, d.platform, d.label, d.created_at
  from public.user_devices d
  join public.team_members tm on tm.user_id = d.user_id and tm.team_id = p_team_id
  where d.revoked_at is null
  order by d.created_at;
end;
$$;

create or replace function public.request_device_lock(p_team_id uuid, p_device_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_uid uuid := auth.uid();
  v_role text;
  v_device public.user_devices;
  v_request uuid;
begin
  perform public.reject_revoked_device();
  if v_uid is null then raise exception 'not_authenticated'; end if;
  v_role := public.team_role(p_team_id, v_uid);
  if v_role is null or v_role not in ('owner', 'admin') then
    raise exception 'forbidden';
  end if;

  select * into v_device from public.user_devices where id = p_device_id;
  if not found then
    raise exception 'not_a_member';
  end if;
  if not public.is_team_member(p_team_id, v_device.user_id) then
    raise exception 'not_a_member';
  end if;

  select id into v_request
  from public.device_clear_requests
  where device_id = p_device_id and status = 'pending';
  if v_request is not null then
    return jsonb_build_object('request_id', v_request, 'status', 'pending');
  end if;

  update public.user_devices
  set revoked_at = now(), updated_at = now()
  where id = p_device_id;

  delete from auth.sessions
  where id = v_device.session_id and user_id = v_device.user_id;

  if v_device.push_token is not null then
    delete from public.push_tokens
    where user_id = v_device.user_id and token = v_device.push_token;
  end if;

  insert into public.device_clear_requests (
    device_id, team_id, actor_user_id, target_user_id, status
  )
  values (p_device_id, p_team_id, v_uid, v_device.user_id, 'pending')
  returning id into v_request;

  insert into public.device_access_audit (
    actor_user_id, target_user_id, device_id, team_id, status
  )
  values (v_uid, v_device.user_id, p_device_id, p_team_id, 'revoked');

  insert into public.push_outbox (event_type, team_id, actor_user_id, title, body, data)
  values (
    'device_check',
    p_team_id,
    v_uid,
    'SafeRadius',
    'Open SafeRadius to check this phone.',
    jsonb_build_object('type', 'device_check', 'device_id', p_device_id)
  );

  return jsonb_build_object('request_id', v_request, 'status', 'pending');
end;
$$;

create or replace function public.device_secret_matches(p_device_id uuid, p_secret text)
returns public.user_devices
language plpgsql
security definer
set search_path = public
as $$
declare
  v_device public.user_devices;
  v_fails int;
begin
  if p_secret is null or char_length(p_secret) < 32 then
    return null;
  end if;
  select * into v_device from public.user_devices where id = p_device_id;
  if not found then
    return null;
  end if;
  select count(*) into v_fails
  from public.device_secret_failures
  where device_id = p_device_id and failed_at > now() - interval '10 minutes';
  if v_fails >= 8 then
    return null;
  end if;
  if v_device.secret_hash is distinct from public.device_secret_hash(p_secret) then
    insert into public.device_secret_failures (device_id) values (p_device_id);
    return null;
  end if;
  delete from public.device_secret_failures where device_id = p_device_id;
  return v_device;
end;
$$;

create or replace function public.poll_device_clear(p_device_id uuid, p_secret text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_device public.user_devices;
begin
  v_device := public.device_secret_matches(p_device_id, p_secret);
  if v_device is null then
    return jsonb_build_object('pending', false);
  end if;
  return jsonb_build_object(
    'pending',
    exists (
      select 1 from public.device_clear_requests
      where device_id = p_device_id and status = 'pending'
    )
  );
end;
$$;

create or replace function public.ack_device_clear(p_device_id uuid, p_secret text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_device public.user_devices;
  v_request public.device_clear_requests;
begin
  v_device := public.device_secret_matches(p_device_id, p_secret);
  if v_device is null then
    return jsonb_build_object('status', 'none');
  end if;

  select * into v_request
  from public.device_clear_requests
  where device_id = p_device_id and status = 'pending'
  order by created_at
  limit 1;

  if v_request.id is null then
    if exists (
      select 1 from public.device_clear_requests
      where device_id = p_device_id and status = 'acknowledged'
    ) then
      return jsonb_build_object('status', 'acknowledged');
    end if;
    return jsonb_build_object('status', 'none');
  end if;

  update public.device_clear_requests
  set status = 'acknowledged', acknowledged_at = now()
  where id = v_request.id and status = 'pending';

  insert into public.device_access_audit (
    actor_user_id, target_user_id, device_id, team_id, status
  )
  values (
    v_request.actor_user_id, v_request.target_user_id, p_device_id, v_request.team_id, 'acknowledged'
  );

  return jsonb_build_object('status', 'acknowledged');
end;
$$;

revoke all on function public.register_device(uuid, text, text, text, text) from public;
revoke all on function public.list_team_devices(uuid) from public;
revoke all on function public.request_device_lock(uuid, uuid) from public;
revoke all on function public.device_secret_matches(uuid, text) from public;
revoke all on function public.poll_device_clear(uuid, text) from public;
revoke all on function public.ack_device_clear(uuid, text) from public;

grant execute on function public.register_device(uuid, text, text, text, text) to authenticated;
grant execute on function public.list_team_devices(uuid) to authenticated;
grant execute on function public.request_device_lock(uuid, uuid) to authenticated;
grant execute on function public.poll_device_clear(uuid, text) to anon, authenticated;
grant execute on function public.ack_device_clear(uuid, text) to anon, authenticated;

alter role authenticator set pgrst.db_pre_request = 'public.reject_revoked_device';
notify pgrst, 'reload config';
