-- Milestone 7: team chat, locations, push tokens / preferences, rate limits.

-- ---------------------------------------------------------------------------
-- team_messages
-- ---------------------------------------------------------------------------
create table if not exists public.team_messages (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams (id) on delete cascade,
  sender_id uuid not null references auth.users (id) on delete cascade,
  body text not null check (char_length(trim(body)) between 1 and 2000),
  kind text not null check (kind in ('text', 'incident_card', 'service_card', 'system')),
  payload jsonb not null default '{}'::jsonb,
  client_id uuid,
  created_at timestamptz not null default now(),
  edited_at timestamptz,
  deleted_at timestamptz
);

create unique index if not exists team_messages_client_id_uniq
  on public.team_messages (team_id, sender_id, client_id)
  where client_id is not null;

create index if not exists team_messages_team_created_idx
  on public.team_messages (team_id, created_at desc, id desc);

alter table public.team_messages enable row level security;

create policy team_messages_select_member on public.team_messages
  for select using (public.is_team_member(team_id));

create policy team_messages_insert_self on public.team_messages
  for insert with check (
    auth.uid() = sender_id
    and public.is_team_member(team_id)
    and char_length(trim(body)) between 1 and 2000
  );

create policy team_messages_update_soft_delete on public.team_messages
  for update using (
    (
      auth.uid() = sender_id
      and public.is_team_member(team_id)
    )
    or public.team_role(team_id) in ('owner', 'admin')
  );

-- ---------------------------------------------------------------------------
-- unread / reads
-- ---------------------------------------------------------------------------
create table if not exists public.team_message_reads (
  team_id uuid not null references public.teams (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  last_read_at timestamptz not null default now(),
  primary key (team_id, user_id)
);

alter table public.team_message_reads enable row level security;

create policy team_message_reads_select_own on public.team_message_reads
  for select using (auth.uid() = user_id and public.is_team_member(team_id));

create policy team_message_reads_upsert_own on public.team_message_reads
  for insert with check (auth.uid() = user_id and public.is_team_member(team_id));

create policy team_message_reads_update_own on public.team_message_reads
  for update using (auth.uid() = user_id and public.is_team_member(team_id));

-- ---------------------------------------------------------------------------
-- live locations (one row per member per team; no history)
-- ---------------------------------------------------------------------------
create table if not exists public.team_locations (
  team_id uuid not null references public.teams (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  latitude double precision not null,
  longitude double precision not null,
  accuracy_m double precision,
  updated_at timestamptz not null default now(),
  sharing_until timestamptz,
  primary key (team_id, user_id)
);

create index if not exists team_locations_team_idx on public.team_locations (team_id);

alter table public.team_locations enable row level security;

create policy team_locations_select_member on public.team_locations
  for select using (public.is_team_member(team_id));

create policy team_locations_upsert_own on public.team_locations
  for insert with check (auth.uid() = user_id and public.is_team_member(team_id));

create policy team_locations_update_own on public.team_locations
  for update using (auth.uid() = user_id and public.is_team_member(team_id));

create policy team_locations_delete_own on public.team_locations
  for delete using (auth.uid() = user_id);

-- ---------------------------------------------------------------------------
-- push tokens + notification prefs
-- ---------------------------------------------------------------------------
create table if not exists public.push_tokens (
  user_id uuid not null references auth.users (id) on delete cascade,
  token text not null,
  platform text not null check (platform in ('ios', 'android', 'web', 'unknown')),
  updated_at timestamptz not null default now(),
  primary key (user_id, token)
);

alter table public.push_tokens enable row level security;

create policy push_tokens_select_own on public.push_tokens
  for select using (auth.uid() = user_id);
create policy push_tokens_insert_own on public.push_tokens
  for insert with check (auth.uid() = user_id);
create policy push_tokens_update_own on public.push_tokens
  for update using (auth.uid() = user_id);
create policy push_tokens_delete_own on public.push_tokens
  for delete using (auth.uid() = user_id);

create table if not exists public.notification_settings (
  user_id uuid primary key references auth.users (id) on delete cascade,
  push_enabled boolean not null default false,
  chat_enabled boolean not null default true,
  urgent_reports_enabled boolean not null default true,
  muted_team_ids uuid[] not null default '{}',
  updated_at timestamptz not null default now()
);

alter table public.notification_settings enable row level security;

create policy notification_settings_own on public.notification_settings
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- ---------------------------------------------------------------------------
-- message / report rate limits
-- ---------------------------------------------------------------------------
create table if not exists public.team_message_rate (
  user_id uuid not null,
  team_id uuid not null,
  window_start timestamptz not null,
  count int not null default 0,
  primary key (user_id, team_id, window_start)
);

create table if not exists public.team_report_rate (
  user_id uuid not null,
  team_id uuid not null,
  window_start timestamptz not null,
  count int not null default 0,
  primary key (user_id, team_id, window_start)
);

alter table public.team_message_rate enable row level security;
alter table public.team_report_rate enable row level security;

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
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  delete from public.team_locations where team_id = p_team_id and user_id = auth.uid();
end;
$$;

create or replace function public.clear_expired_team_locations()
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  n int;
begin
  delete from public.team_locations
  where sharing_until is not null and sharing_until < now();
  get diagnostics n = row_count;
  return n;
end;
$$;

-- Rate-limit team reports (10 / hour) via trigger on insert
create or replace function public.enforce_team_report_rate()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_window timestamptz := date_trunc('hour', now());
  v_count int;
begin
  insert into public.team_report_rate (user_id, team_id, window_start, count)
  values (new.user_id, new.team_id, v_window, 1)
  on conflict (user_id, team_id, window_start)
  do update set count = public.team_report_rate.count + 1
  returning count into v_count;

  if v_count > 10 then
    raise exception 'report_rate_limited';
  end if;
  return new;
end;
$$;

drop trigger if exists team_reports_rate_limit on public.team_reports;
create trigger team_reports_rate_limit
  before insert on public.team_reports
  for each row execute function public.enforce_team_report_rate();

revoke all on function public.send_team_message(uuid, text, text, jsonb, uuid) from public;
revoke all on function public.mark_team_read(uuid, timestamptz) from public;
revoke all on function public.upsert_team_location(uuid, double precision, double precision, double precision, timestamptz) from public;
revoke all on function public.clear_team_location(uuid) from public;
revoke all on function public.clear_expired_team_locations() from public;

grant execute on function public.send_team_message(uuid, text, text, jsonb, uuid) to authenticated;
grant execute on function public.mark_team_read(uuid, timestamptz) to authenticated;
grant execute on function public.upsert_team_location(uuid, double precision, double precision, double precision, timestamptz) to authenticated;
grant execute on function public.clear_team_location(uuid) to authenticated;
-- clear_expired callable by service role / scheduled jobs
grant execute on function public.clear_expired_team_locations() to service_role;

-- Realtime
alter publication supabase_realtime add table public.team_messages;
alter publication supabase_realtime add table public.team_locations;
alter publication supabase_realtime add table public.team_members;

-- Push outbox for Database Webhook / Edge Function
create table if not exists public.push_outbox (
  id bigserial primary key,
  event_type text not null,
  team_id uuid,
  actor_user_id uuid,
  title text not null,
  body text not null,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  processed_at timestamptz
);

alter table public.push_outbox enable row level security;
-- no client access; Edge Function uses service role

create or replace function public.enqueue_chat_push()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.kind = 'system' and new.deleted_at is not null then
    return new;
  end if;
  if new.deleted_at is not null then
    return new;
  end if;

  insert into public.push_outbox (event_type, team_id, actor_user_id, title, body, data)
  values (
    'chat_message',
    new.team_id,
    new.sender_id,
    'New team message',
    left(new.body, 120),
    jsonb_build_object(
      'teamId', new.team_id,
      'messageId', new.id,
      'kind', new.kind
    )
  );
  return new;
end;
$$;

drop trigger if exists team_messages_enqueue_push on public.team_messages;
create trigger team_messages_enqueue_push
  after insert on public.team_messages
  for each row execute function public.enqueue_chat_push();

create or replace function public.enqueue_urgent_report_push()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.severity >= 4 then
    insert into public.push_outbox (event_type, team_id, actor_user_id, title, body, data)
    values (
      'urgent_report',
      new.team_id,
      new.user_id,
      'Urgent team report',
      left(coalesce(new.category, 'report') || ': ' || coalesce(new.note, ''), 120),
      jsonb_build_object(
        'teamId', new.team_id,
        'reportId', new.id,
        'severity', new.severity
      )
    );
  end if;
  return new;
end;
$$;

drop trigger if exists team_reports_enqueue_push on public.team_reports;
create trigger team_reports_enqueue_push
  after insert on public.team_reports
  for each row execute function public.enqueue_urgent_report_push();
