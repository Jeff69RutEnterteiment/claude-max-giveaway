-- Publish only leaderboard-safe fields; never expose participant email or private submission details.
create table if not exists public.public_leaderboard (
  submission_id uuid primary key,
  creator_name text not null,
  project_name text not null,
  category text not null,
  project_url text not null,
  score integer not null,
  created_at timestamptz not null
);
alter table public.public_leaderboard enable row level security;
drop policy if exists "Anyone can read approved leaderboard" on public.public_leaderboard;
create policy "Anyone can read approved leaderboard" on public.public_leaderboard
  for select to anon, authenticated using (true);

create or replace function public.sync_public_leaderboard()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (tg_op = 'DELETE') then
    delete from public.public_leaderboard where submission_id = old.id;
    return old;
  end if;
  if (new.status = 'approved') then
    insert into public.public_leaderboard(submission_id,creator_name,project_name,category,project_url,score,created_at)
    values(new.id,new.creator_name,new.project_name,new.category,new.project_url,new.score,new.created_at)
    on conflict (submission_id) do update set creator_name=excluded.creator_name,project_name=excluded.project_name,category=excluded.category,project_url=excluded.project_url,score=excluded.score,created_at=excluded.created_at;
  else
    delete from public.public_leaderboard where submission_id = new.id;
  end if;
  return new;
end $$;

drop trigger if exists submissions_sync_public_leaderboard on public.submissions;
create trigger submissions_sync_public_leaderboard
after insert or update of status,score,creator_name,project_name,category,project_url or delete
on public.submissions for each row execute function public.sync_public_leaderboard();

insert into public.public_leaderboard(submission_id,creator_name,project_name,category,project_url,score,created_at)
select id,creator_name,project_name,category,project_url,score,created_at from public.submissions where status='approved'
on conflict (submission_id) do update set creator_name=excluded.creator_name,project_name=excluded.project_name,category=excluded.category,project_url=excluded.project_url,score=excluded.score,created_at=excluded.created_at;

do $$
begin
  alter publication supabase_realtime add table public.public_leaderboard;
exception when duplicate_object then null;
when undefined_object then null;
end $$;
