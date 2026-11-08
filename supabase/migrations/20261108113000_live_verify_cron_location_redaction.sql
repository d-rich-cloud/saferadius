-- Live verification:
--   * pg_cron deletes expired team_locations with no manual call.
--   * pg_cron + pg_net drains push_outbox by calling push-dispatch.
--     The function URL and secret key are read from Vault at run time.
--     They are not stored in this migration. See docs/VERIFY_LOCALLY.md.
--   * leave_team / remove_member delete that member's team_locations row.
--   * KEEP_REDACTED: deleting auth.users nulls sender_id instead of
--     cascading the chat row away, so clients can show "Deleted user".

create extension if not exists pg_cron;
create extension if not exists pg_net;

-- team_members SELECT policy queried team_members again, which recurses under RLS.
-- Profiles and teams policies join team_members, so they failed the same way
-- (teammates could not load each other's names). Use the security-definer helper.
drop policy if exists team_members_select_same_team on public.team_members;
create policy team_members_select_same_team on public.team_members
  for select using (public.is_team_member(team_id));

-- PostgREST can embed profiles only when a foreign key points at public.profiles.
-- team_members.user_id already references auth.users, which is not enough for
-- profiles:user_id(...) and the team screen's member list.
alter table public.team_members
  drop constraint if exists team_members_user_profile_fkey;
alter table public.team_members
  add constraint team_members_user_profile_fkey
  foreign key (user_id) references public.profiles (id) on delete cascade;

-- create_team calls this under search_path = public. pgcrypto lives in
-- extensions, so an unqualified gen_random_bytes fails on a fresh database.
create or replace function public.generate_invite_code()
returns text
language plpgsql
set search_path = public, extensions
as $$
declare
  raw text;
  code text;
begin
  loop
    raw := encode(extensions.gen_random_bytes(6), 'base64');
    code := upper(regexp_replace(raw, '[^A-Za-z0-9]', '', 'g'));
    code := substr(code || 'X', 1, 8);
    exit when not exists (select 1 from public.teams t where t.invite_code = code);
  end loop;
  return code;
end;
$$;

select cron.unschedule(jobid)
from cron.job
where jobname in ('clear-expired-team-locations', 'push-outbox-drain');

select cron.schedule(
  'clear-expired-team-locations',
  '10 seconds',
  $$select public.clear_expired_team_locations();$$
);

select cron.schedule(
  'push-outbox-drain',
  '10 seconds',
  $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url')
            || '/functions/v1/push-dispatch',
    body := '{}'::jsonb,
    params := '{}'::jsonb,
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'apikey', (select decrypted_secret from vault.decrypted_secrets where name = 'secret_key'),
      'Authorization',
      'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'secret_key')
    ),
    timeout_milliseconds := 5000
  )
  where exists (select 1 from public.push_outbox where processed_at is null)
    and exists (select 1 from vault.decrypted_secrets where name = 'project_url')
    and exists (select 1 from vault.decrypted_secrets where name = 'secret_key');
  $$
);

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

alter table public.team_messages drop constraint if exists team_messages_sender_id_fkey;
alter table public.team_messages alter column sender_id drop not null;
alter table public.team_messages
  add constraint team_messages_sender_id_fkey
  foreign key (sender_id) references auth.users (id) on delete set null;
