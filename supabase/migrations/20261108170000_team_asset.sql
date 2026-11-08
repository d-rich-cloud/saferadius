-- Shared team asset. Only owner/admin may set it, and only to a current member.
-- Removing that member, or deleting the user, clears the pointer.

alter table public.teams
  add column if not exists asset_user_id uuid;

alter table public.teams
  drop constraint if exists teams_asset_user_id_fkey;

alter table public.teams
  add constraint teams_asset_user_id_fkey
  foreign key (asset_user_id) references auth.users (id) on delete set null;

create or replace function public.enforce_team_asset_member()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.asset_user_id is not null
     and public.team_role(new.id, new.asset_user_id) is null then
    raise exception 'asset_not_member';
  end if;
  return new;
end;
$$;

drop trigger if exists teams_asset_must_be_member on public.teams;
create trigger teams_asset_must_be_member
  before insert or update of asset_user_id on public.teams
  for each row
  execute function public.enforce_team_asset_member();

create or replace function public.clear_team_asset_on_member_delete()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.teams
  set asset_user_id = null
  where id = old.team_id
    and asset_user_id = old.user_id;
  return old;
end;
$$;

drop trigger if exists team_members_clear_asset on public.team_members;
create trigger team_members_clear_asset
  after delete on public.team_members
  for each row
  execute function public.clear_team_asset_on_member_delete();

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

revoke all on function public.set_team_asset(uuid, uuid) from public;
grant execute on function public.set_team_asset(uuid, uuid) to authenticated;

do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'teams'
  ) then
    alter publication supabase_realtime add table public.teams;
  end if;
end $$;
