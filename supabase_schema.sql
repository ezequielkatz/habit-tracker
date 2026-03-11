-- ============================================
-- HABIT TRACKER — Supabase Schema
-- Run this in: Supabase → SQL Editor → New query
-- ============================================

-- 1. HABITS TABLE
create table habits (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references auth.users(id) on delete cascade not null,
  habit_id text not null,
  name text not null,
  icon text not null default '⭐',
  goal integer not null default 5,
  created_at timestamp with time zone default now()
);

-- 2. CHECKS TABLE
create table checks (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references auth.users(id) on delete cascade not null,
  habit_id text not null,
  week_key date not null,       -- Monday of the week, e.g. 2026-03-09
  day_index integer not null,   -- 0=Mon, 6=Sun
  created_at timestamp with time zone default now(),
  unique(user_id, habit_id, week_key, day_index)
);

-- 3. NOTES TABLE
create table notes (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references auth.users(id) on delete cascade not null,
  date date not null,
  theme text not null default 'Goal',
  text text not null,
  created_at timestamp with time zone default now()
);

-- ============================================
-- ROW LEVEL SECURITY (RLS)
-- Each user can only see and modify their own data
-- ============================================

alter table habits enable row level security;
alter table checks enable row level security;
alter table notes  enable row level security;

-- HABITS policies
create policy "Users can read own habits"   on habits for select using (auth.uid() = user_id);
create policy "Users can insert own habits" on habits for insert with check (auth.uid() = user_id);
create policy "Users can update own habits" on habits for update using (auth.uid() = user_id);
create policy "Users can delete own habits" on habits for delete using (auth.uid() = user_id);

-- CHECKS policies
create policy "Users can read own checks"   on checks for select using (auth.uid() = user_id);
create policy "Users can insert own checks" on checks for insert with check (auth.uid() = user_id);
create policy "Users can delete own checks" on checks for delete using (auth.uid() = user_id);

-- NOTES policies
create policy "Users can read own notes"   on notes for select using (auth.uid() = user_id);
create policy "Users can insert own notes" on notes for insert with check (auth.uid() = user_id);
create policy "Users can delete own notes" on notes for delete using (auth.uid() = user_id);
