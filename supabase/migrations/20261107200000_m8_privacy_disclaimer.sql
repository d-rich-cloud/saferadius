-- Milestone 8: disclaimer acceptance columns on profiles.

alter table public.profiles
  add column if not exists disclaimer_version_accepted text,
  add column if not exists disclaimer_accepted_at timestamptz;

comment on column public.profiles.disclaimer_version_accepted is
  'Version string of the first-run safety disclaimer the user accepted.';
comment on column public.profiles.disclaimer_accepted_at is
  'When the user accepted the current disclaimer version.';
