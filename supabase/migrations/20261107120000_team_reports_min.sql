-- Milestone 3B: minimal teams + team_reports for RLS and live team layer.
-- Full team management arrives in Milestone 6.

create extension if not exists "pgcrypto";

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text,
  avatar_url text,
  created_at timestamptz not null default now()
);

create table if not exists public.teams (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  invite_code text not null unique,
  created_by uuid references auth.users (id),
  created_at timestamptz not null default now()
);

create table if not exists public.team_members (
  team_id uuid not null references public.teams (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null check (role in ('owner', 'admin', 'member')),
  joined_at timestamptz not null default now(),
  primary key (team_id, user_id)
);

create table if not exists public.team_reports (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  category text not null check (
    category in ('threat', 'suspicious', 'medical', 'hazard', 'all-clear', 'other')
  ),
  severity int not null check (severity between 1 and 5),
  note text not null check (char_length(note) <= 500),
  latitude double precision not null,
  longitude double precision not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '6 hours'),
  resolved_at timestamptz
);

create index if not exists team_reports_team_active_idx
  on public.team_reports (team_id, created_at desc)
  where resolved_at is null;

alter table public.profiles enable row level security;
alter table public.teams enable row level security;
alter table public.team_members enable row level security;
alter table public.team_reports enable row level security;

-- Profiles: users can read teammates' profiles later; for now read/update own.
create policy profiles_select_own on public.profiles
  for select using (auth.uid() = id);
create policy profiles_upsert_own on public.profiles
  for insert with check (auth.uid() = id);
create policy profiles_update_own on public.profiles
  for update using (auth.uid() = id);

-- Teams: members can read their teams
create policy teams_select_member on public.teams
  for select using (
    exists (
      select 1 from public.team_members tm
      where tm.team_id = teams.id and tm.user_id = auth.uid()
    )
  );

create policy teams_insert_authenticated on public.teams
  for insert with check (auth.uid() = created_by);

-- Team members
create policy team_members_select_same_team on public.team_members
  for select using (
    exists (
      select 1 from public.team_members mine
      where mine.team_id = team_members.team_id and mine.user_id = auth.uid()
    )
  );

create policy team_members_insert_self on public.team_members
  for insert with check (auth.uid() = user_id);

-- Team reports: members read/insert; author or admin resolve/delete
create policy team_reports_select_member on public.team_reports
  for select using (
    exists (
      select 1 from public.team_members tm
      where tm.team_id = team_reports.team_id and tm.user_id = auth.uid()
    )
  );

create policy team_reports_insert_member on public.team_reports
  for insert with check (
    auth.uid() = user_id
    and exists (
      select 1 from public.team_members tm
      where tm.team_id = team_reports.team_id and tm.user_id = auth.uid()
    )
    and char_length(note) <= 500
  );

create policy team_reports_update_author_or_admin on public.team_reports
  for update using (
    auth.uid() = user_id
    or exists (
      select 1 from public.team_members tm
      where tm.team_id = team_reports.team_id
        and tm.user_id = auth.uid()
        and tm.role in ('owner', 'admin')
    )
  );

create policy team_reports_delete_author_or_admin on public.team_reports
  for delete using (
    auth.uid() = user_id
    or exists (
      select 1 from public.team_members tm
      where tm.team_id = team_reports.team_id
        and tm.user_id = auth.uid()
        and tm.role in ('owner', 'admin')
    )
  );

-- Seed helper note: create a team after first user signs up, e.g.:
-- insert into teams (name, invite_code, created_by) values ('SafeRadius Dev', 'DEVTEAM1', auth.uid());
-- insert into team_members (team_id, user_id, role) values (<team_id>, auth.uid(), 'owner');

alter publication supabase_realtime add table public.team_reports;
