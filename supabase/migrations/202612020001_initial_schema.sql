-- Claude Creator Challenge: private submissions + public approved leaderboard.
create extension if not exists pgcrypto;

create table if not exists public.submissions (
  id uuid primary key default gen_random_uuid(),
  creator_name text not null check (char_length(creator_name) between 1 and 60),
  email text not null,
  email_hash text not null,
  project_name text not null check (char_length(project_name) between 1 and 90),
  category text not null,
  project_url text not null,
  description text not null check (char_length(description) between 1 and 1200),
  proof_url text,
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  score integer not null default 0 check (score between 0 and 100),
  created_at timestamptz not null default now()
);

create index if not exists submissions_status_score_idx on public.submissions(status, score desc);
create index if not exists submissions_email_hash_idx on public.submissions(email_hash);

create table if not exists public.participant_bans (
  id uuid primary key default gen_random_uuid(),
  email_hash text not null unique,
  reason text not null check (char_length(reason) between 3 and 500),
  created_at timestamptz not null default now()
);

create table if not exists public.contest_settings (
  id integer primary key default 1 check (id = 1),
  ends_at timestamptz not null default '2027-01-01T23:59:59Z',
  ended boolean not null default false,
  updated_at timestamptz not null default now()
);
insert into public.contest_settings(id) values (1) on conflict (id) do nothing;

create table if not exists public.admin_login_attempts (
  id bigint generated always as identity primary key,
  ip_hash text not null,
  attempted_at timestamptz not null default now()
);
create index if not exists admin_login_attempts_ip_time_idx on public.admin_login_attempts(ip_hash, attempted_at desc);

alter table public.submissions enable row level security;
alter table public.participant_bans enable row level security;
alter table public.contest_settings enable row level security;
alter table public.admin_login_attempts enable row level security;

-- No direct anon/authenticated table policies. All reads/writes go through the Edge Function.
-- Enable Realtime for submissions if it is not already in the publication.
do $$
begin
  alter publication supabase_realtime add table public.submissions;
exception when duplicate_object then null;
when undefined_object then null;
end $$;
