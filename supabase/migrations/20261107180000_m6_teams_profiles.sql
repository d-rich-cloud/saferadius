-- Milestone 6: extend profiles/teams/members, security-definer RPCs, avatars storage.

create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------------------
-- profiles
-- ---------------------------------------------------------------------------
alter table public.profiles
  add column if not exists updated_at timestamptz not null default now();

-- display_name required for app use; allow null only until first-login prompt
alter table public.profiles
  drop constraint if exists profiles_display_name_len;
alter table public.profiles
  add constraint profiles_display_name_len
  check (
    display_name is null
    or (char_length(trim(display_name)) between 1 and 40)
  );

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists profiles_set_updated_at on public.profiles;
create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- Auto-create profile on signup
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    nullif(trim(coalesce(new.raw_user_meta_data->>'display_name', '')), '')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Teammates can read each other's profiles
drop policy if exists profiles_select_own on public.profiles;
drop policy if exists profiles_select_self_or_teammate on public.profiles;
create policy profiles_select_self_or_teammate on public.profiles
  for select using (
    auth.uid() = id
    or exists (
      select 1
      from public.team_members mine
      join public.team_members theirs
        on theirs.team_id = mine.team_id
      where mine.user_id = auth.uid()
        and theirs.user_id = profiles.id
    )
  );

-- ---------------------------------------------------------------------------
-- teams extensions
-- ---------------------------------------------------------------------------
alter table public.teams
  add column if not exists invite_code_rotated_at timestamptz;

-- Ensure invite codes are uppercased for case-insensitive matching
update public.teams set invite_code = upper(invite_code) where invite_code <> upper(invite_code);

create or replace function public.generate_invite_code()
returns text
language plpgsql
as $$
declare
  raw text;
  code text;
begin
  loop
    raw := encode(gen_random_bytes(6), 'base64');
    code := upper(regexp_replace(raw, '[^A-Za-z0-9]', '', 'g'));
    code := substr(code || 'X', 1, 8);
    exit when not exists (select 1 from public.teams t where t.invite_code = code);
  end loop;
  return code;
end;
$$;

-- Backfill missing invite codes / rotation timestamps
update public.teams
set invite_code = public.generate_invite_code()
where invite_code is null or length(trim(invite_code)) < 6;

update public.teams
set invite_code_rotated_at = coalesce(invite_code_rotated_at, created_at)
where invite_code_rotated_at is null;

-- Seed / ensure a known dev invite code exists for local docs (no-op if rows exist)
-- Dev teams are created via create_team RPC after first user signs up.

create unique index if not exists teams_invite_code_unique_idx on public.teams (invite_code);

-- ---------------------------------------------------------------------------
-- team_members: enforce single owner
-- ---------------------------------------------------------------------------
create or replace function public.enforce_single_owner()
returns trigger
language plpgsql
as $$
declare
  owner_count int;
begin
  if tg_op = 'DELETE' then
    if old.role = 'owner' then
      select count(*) into owner_count
      from public.team_members
      where team_id = old.team_id and role = 'owner' and user_id <> old.user_id;
      if owner_count < 1 then
        raise exception 'team_must_have_owner';
      end if;
    end if;
    return old;
  end if;

  if new.role = 'owner' then
    update public.team_members
    set role = 'admin'
    where team_id = new.team_id and role = 'owner' and user_id <> new.user_id;
  end if;

  select count(*) into owner_count
  from public.team_members
  where team_id = new.team_id and role = 'owner';

  if tg_op = 'INSERT' and new.role = 'owner' then
    owner_count := owner_count; -- counted before insert in AFTER? use BEFORE
  end if;

  return new;
end;
$$;

-- Use BEFORE INSERT/UPDATE for ownership transfer; separate check for delete
drop trigger if exists team_members_single_owner on public.team_members;
create trigger team_members_single_owner
  before insert or update of role on public.team_members
  for each row execute function public.enforce_single_owner();

create or replace function public.prevent_ownerless_delete()
returns trigger
language plpgsql
as $$
declare
  remaining int;
begin
  if old.role = 'owner' then
    select count(*) into remaining
    from public.team_members
    where team_id = old.team_id and role = 'owner' and user_id <> old.user_id;
    if remaining < 1 then
      -- Allow if team is being deleted (no remaining members) handled by leave_team
      select count(*) into remaining from public.team_members where team_id = old.team_id and user_id <> old.user_id;
      if remaining > 0 then
        raise exception 'owner_cannot_leave_without_transfer';
      end if;
    end if;
  end if;
  return old;
end;
$$;

drop trigger if exists team_members_prevent_ownerless on public.team_members;
create trigger team_members_prevent_ownerless
  before delete on public.team_members
  for each row execute function public.prevent_ownerless_delete();

-- ---------------------------------------------------------------------------
-- helpers
-- ---------------------------------------------------------------------------
create or replace function public.is_team_member(p_team_id uuid, p_user_id uuid default auth.uid())
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.team_members
    where team_id = p_team_id and user_id = p_user_id
  );
$$;

create or replace function public.team_role(p_team_id uuid, p_user_id uuid default auth.uid())
returns text
language sql
stable
security definer
set search_path = public
as $$
  select role from public.team_members
  where team_id = p_team_id and user_id = p_user_id
  limit 1;
$$;

revoke all on function public.is_team_member(uuid, uuid) from public;
revoke all on function public.team_role(uuid, uuid) from public;
grant execute on function public.is_team_member(uuid, uuid) to authenticated;
grant execute on function public.team_role(uuid, uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- invite join rate limit
-- ---------------------------------------------------------------------------
create table if not exists public.invite_join_attempts (
  id bigserial primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  attempted_code text not null,
  success boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists invite_join_attempts_user_hour_idx
  on public.invite_join_attempts (user_id, created_at desc);

alter table public.invite_join_attempts enable row level security;
-- no client policies: only security definer functions write/read

-- ---------------------------------------------------------------------------
-- RPCs
-- ---------------------------------------------------------------------------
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
  if v_uid is null then raise exception 'not_authenticated'; end if;
  v_role := public.team_role(p_team_id, v_uid);
  if v_role is null then raise exception 'not_a_member'; end if;

  select count(*) into v_others
  from public.team_members
  where team_id = p_team_id and user_id <> v_uid;

  if v_role = 'owner' and v_others > 0 then
    raise exception 'owner_must_transfer_first';
  end if;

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
  if v_uid is null then raise exception 'not_authenticated'; end if;
  v_actor := public.team_role(p_team_id, v_uid);
  v_target := public.team_role(p_team_id, p_user_id);
  if v_actor is null or v_target is null then raise exception 'not_a_member'; end if;
  if v_actor not in ('owner', 'admin') then raise exception 'forbidden'; end if;
  if p_user_id = v_uid then raise exception 'use_leave_team'; end if;
  if v_target = 'owner' then raise exception 'cannot_remove_owner'; end if;
  if v_actor = 'admin' and v_target = 'admin' then raise exception 'admin_cannot_remove_admin'; end if;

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

  -- Ensure at least one owner remains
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

revoke all on function public.create_team(text) from public;
revoke all on function public.join_team(text) from public;
revoke all on function public.leave_team(uuid) from public;
revoke all on function public.remove_member(uuid, uuid) from public;
revoke all on function public.set_member_role(uuid, uuid, text) from public;
revoke all on function public.regenerate_invite_code(uuid) from public;

grant execute on function public.create_team(text) to authenticated;
grant execute on function public.join_team(text) to authenticated;
grant execute on function public.leave_team(uuid) to authenticated;
grant execute on function public.remove_member(uuid, uuid) to authenticated;
grant execute on function public.set_member_role(uuid, uuid, text) to authenticated;
grant execute on function public.regenerate_invite_code(uuid) to authenticated;

-- Tighten teams insert: prefer RPC; keep select for members
drop policy if exists teams_insert_authenticated on public.teams;
-- Members can still see invite code of their teams
drop policy if exists teams_update_admin on public.teams;
create policy teams_update_admin on public.teams
  for update using (
    public.team_role(id) in ('owner', 'admin')
  );

-- Block direct client inserts into team_members except via RPC
drop policy if exists team_members_insert_self on public.team_members;
-- Admins/owners can still be listed; no direct insert policy (RPC is security definer)

drop policy if exists team_members_delete_self_or_admin on public.team_members;
create policy team_members_delete_self_or_admin on public.team_members
  for delete using (
    auth.uid() = user_id
    or public.team_role(team_id) in ('owner', 'admin')
  );

-- ---------------------------------------------------------------------------
-- Storage: avatars bucket
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('avatars', 'avatars', true)
on conflict (id) do nothing;

drop policy if exists avatars_read_authenticated on storage.objects;
create policy avatars_read_authenticated on storage.objects
  for select using (
    bucket_id = 'avatars'
    and auth.role() = 'authenticated'
  );

drop policy if exists avatars_insert_own_folder on storage.objects;
create policy avatars_insert_own_folder on storage.objects
  for insert with check (
    bucket_id = 'avatars'
    and auth.uid()::text = (storage.foldername(name))[1]
  );

drop policy if exists avatars_update_own_folder on storage.objects;
create policy avatars_update_own_folder on storage.objects
  for update using (
    bucket_id = 'avatars'
    and auth.uid()::text = (storage.foldername(name))[1]
  );

drop policy if exists avatars_delete_own_folder on storage.objects;
create policy avatars_delete_own_folder on storage.objects
  for delete using (
    bucket_id = 'avatars'
    and auth.uid()::text = (storage.foldername(name))[1]
  );
