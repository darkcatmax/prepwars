-- PrepWars Initial Database Schema
-- Includes all core tables, foreign keys, indexes, strict Row Level Security, and Realtime publication.

create extension if not exists "pgcrypto";

-- 1. Profiles
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text unique not null check (username ~ '^[a-zA-Z0-9_]{3,16}$'),
  avatar text not null default 'violet',
  xp integer not null default 0,
  streak integer not null default 0,
  last_played_date date,
  wins integer not null default 0,
  losses integer not null default 0,
  draws integer not null default 0,
  coins integer not null default 300,
  matches_played integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. Friendships
create table if not exists public.friendships (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  friend_id uuid not null references public.profiles (id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'blocked')),
  created_at timestamptz not null default now(),
  unique (user_id, friend_id),
  check (user_id <> friend_id)
);

-- 3. Quizzes
create table if not exists public.quizzes (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references public.profiles (id) on delete set null,
  title text not null,
  subject text not null default 'General',
  topic text not null default 'General',
  subtopic text not null default '',
  folder text not null default 'My quizzes',
  is_sample boolean not null default false,
  is_public boolean not null default false,
  blind boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 4. Questions (safe to read when authorized — NO correct answers stored here)
create table if not exists public.questions (
  id uuid primary key default gen_random_uuid(),
  quiz_id uuid not null references public.quizzes (id) on delete cascade,
  order_index integer not null default 0,
  type text not null check (type in ('mcq', 'multi', 'tf', 'fill', 'code_output', 'debug', 'sql', 'scenario', 'aptitude')),
  prompt text not null,
  code text,
  image text,
  options jsonb not null default '[]'::jsonb,
  difficulty text not null default 'medium' check (difficulty in ('easy', 'medium', 'hard')),
  topic text not null default 'General',
  time_limit integer not null default 20 check (time_limit between 5 and 180),
  flagged boolean not null default false,
  flag_reasons jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

-- 5. Answer Keys (strictly protected: never exposed to clients during live matches or blind quizzes)
create table if not exists public.answer_keys (
  question_id uuid primary key references public.questions (id) on delete cascade,
  correct jsonb not null,
  explanation text not null default ''
);

-- 6. Rooms
create table if not exists public.rooms (
  id uuid primary key default gen_random_uuid(),
  code char(6) not null,
  host_id uuid not null references public.profiles (id) on delete cascade,
  quiz_id uuid not null references public.quizzes (id) on delete cascade,
  status text not null default 'lobby' check (status in ('lobby', 'live', 'finished')),
  settings jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create unique index if not exists idx_rooms_open_code on public.rooms (code) where status <> 'finished';

-- 7. Room Players
create table if not exists public.room_players (
  room_id uuid not null references public.rooms (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  ready boolean not null default false,
  connected boolean not null default true,
  joined_at timestamptz not null default now(),
  primary key (room_id, user_id)
);

-- 8. Matches
create table if not exists public.matches (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms (id) on delete cascade,
  quiz_id uuid references public.quizzes (id) on delete set null,
  status text not null default 'live' check (status in ('live', 'finished')),
  phase text not null default 'question' check (phase in ('wager', 'question', 'reveal', 'finished')),
  phase_ends_at timestamptz,
  current_index integer not null default 0,
  settings jsonb not null default '{}'::jsonb,
  state jsonb not null default '{}'::jsonb,
  winner_id uuid references public.profiles (id) on delete set null,
  is_draw boolean not null default false,
  created_at timestamptz not null default now(),
  finished_at timestamptz
);

-- 9. Match Questions (snapshot per match for reproducible reviews & sudden death)
create table if not exists public.match_questions (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.matches (id) on delete cascade,
  question_id uuid not null references public.questions (id) on delete cascade,
  order_index integer not null,
  is_sudden_death boolean not null default false,
  started_at timestamptz,
  ends_at timestamptz,
  closed boolean not null default false,
  unique (match_id, order_index)
);

-- 10. Player Responses (prevent duplicate submissions per match/question/player)
create table if not exists public.player_responses (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.matches (id) on delete cascade,
  question_id uuid not null references public.questions (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  selected jsonb,
  wager integer not null default 0,
  is_correct boolean not null default false,
  points integer not null default 0,
  time_ms integer,
  unanswered boolean not null default false,
  breakdown jsonb not null default '{}'::jsonb,
  submitted_at timestamptz not null default now(),
  unique (match_id, question_id, user_id)
);

-- 11. Match Results (immutable summary for history, leaderboards, analytics)
create table if not exists public.match_results (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.matches (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  score integer not null default 0,
  place integer not null default 1,
  correct integer not null default 0,
  wrong integer not null default 0,
  unanswered integer not null default 0,
  accuracy numeric(5, 4) not null default 0,
  avg_time_ms integer,
  fastest_ms integer,
  longest_streak integer not null default 0,
  xp_earned integer not null default 0,
  topic_stats jsonb not null default '{}'::jsonb,
  mode text not null default 'classic',
  quiz_title text not null default '',
  is_draw boolean not null default false,
  winner_id uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (match_id, user_id)
);

-- 12. Achievements
create table if not exists public.achievements (
  id text primary key,
  name text not null,
  description text not null
);

-- 13. Player Achievements
create table if not exists public.player_achievements (
  user_id uuid not null references public.profiles (id) on delete cascade,
  achievement_id text not null references public.achievements (id) on delete cascade,
  unlocked_at timestamptz not null default now(),
  primary key (user_id, achievement_id)
);

-- 14. Bookmarked Questions
create table if not exists public.bookmarked_questions (
  user_id uuid not null references public.profiles (id) on delete cascade,
  question_id uuid not null references public.questions (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, question_id)
);

-- 15. AI Usage (rate limiting for Gemini Edge Functions)
create table if not exists public.ai_usage (
  id bigserial primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  action text not null default 'generate',
  created_at timestamptz not null default now()
);

-- Indexes
create index if not exists idx_quizzes_owner on public.quizzes (owner_id);
create index if not exists idx_quizzes_folder on public.quizzes (folder);
create index if not exists idx_questions_quiz on public.questions (quiz_id, order_index);
create index if not exists idx_room_players_user on public.room_players (user_id);
create index if not exists idx_matches_room on public.matches (room_id);
create index if not exists idx_responses_match on public.player_responses (match_id, question_id);
create index if not exists idx_results_user_created on public.match_results (user_id, created_at desc);
create index if not exists idx_results_created on public.match_results (created_at desc);
create index if not exists idx_ai_usage_user_time on public.ai_usage (user_id, created_at desc);

-- Row Level Security
alter table public.profiles enable row level security;
alter table public.friendships enable row level security;
alter table public.quizzes enable row level security;
alter table public.questions enable row level security;
alter table public.answer_keys enable row level security;
alter table public.rooms enable row level security;
alter table public.room_players enable row level security;
alter table public.matches enable row level security;
alter table public.match_questions enable row level security;
alter table public.player_responses enable row level security;
alter table public.match_results enable row level security;
alter table public.achievements enable row level security;
alter table public.player_achievements enable row level security;
alter table public.bookmarked_questions enable row level security;
alter table public.ai_usage enable row level security;

-- Profiles: public read for leaderboards, self update only
create policy "profiles_read" on public.profiles for select using (true);
create policy "profiles_insert_self" on public.profiles for insert with check (auth.uid() = id);
create policy "profiles_update_self" on public.profiles for update using (auth.uid() = id);

-- Friendships
create policy "friendships_select" on public.friendships for select using (auth.uid() in (user_id, friend_id));
create policy "friendships_insert" on public.friendships for insert with check (auth.uid() = user_id);
create policy "friendships_update" on public.friendships for update using (auth.uid() = friend_id);
create policy "friendships_delete" on public.friendships for delete using (auth.uid() in (user_id, friend_id));

-- Quizzes
create policy "quizzes_select" on public.quizzes for select using (
  owner_id = auth.uid() or is_sample = true or is_public = true
);
create policy "quizzes_insert" on public.quizzes for insert with check (owner_id = auth.uid() and is_sample = false);
create policy "quizzes_update" on public.quizzes for update using (owner_id = auth.uid() and is_sample = false);
create policy "quizzes_delete" on public.quizzes for delete using (owner_id = auth.uid() and is_sample = false);

-- Questions
create policy "questions_select" on public.questions for select using (
  exists (
    select 1 from public.quizzes q
    where q.id = quiz_id and (q.owner_id = auth.uid() or q.is_sample = true or q.is_public = true)
  )
);
create policy "questions_write" on public.questions for all using (
  exists (
    select 1 from public.quizzes q
    where q.id = quiz_id and q.owner_id = auth.uid() and q.is_sample = false
  )
);

-- Answer Keys: ONLY owner of non-blind, non-sample quiz can read directly.
-- Live matches ALWAYS read answer_keys via service_role inside Edge Functions!
create policy "answer_keys_owner_select" on public.answer_keys for select using (
  exists (
    select 1 from public.questions qu
    join public.quizzes q on q.id = qu.quiz_id
    where qu.id = question_id
      and q.owner_id = auth.uid()
      and q.blind = false
      and q.is_sample = false
  )
);
create policy "answer_keys_owner_write" on public.answer_keys for all using (
  exists (
    select 1 from public.questions qu
    join public.quizzes q on q.id = qu.quiz_id
    where qu.id = question_id
      and q.owner_id = auth.uid()
      and q.is_sample = false
  )
);

-- Rooms & Room Players
create policy "rooms_select_member" on public.rooms for select using (
  host_id = auth.uid() or exists (
    select 1 from public.room_players rp where rp.room_id = id and rp.user_id = auth.uid()
  )
);
create policy "room_players_select_member" on public.room_players for select using (
  exists (
    select 1 from public.room_players rp where rp.room_id = room_id and rp.user_id = auth.uid()
  )
);

-- Matches, Match Questions, Player Responses: mutations happen via service_role Edge Functions only!
create policy "matches_select_member" on public.matches for select using (
  exists (
    select 1 from public.room_players rp where rp.room_id = room_id and rp.user_id = auth.uid()
  )
);
create policy "match_questions_select_member" on public.match_questions for select using (
  exists (
    select 1 from public.matches m
    join public.room_players rp on rp.room_id = m.room_id
    where m.id = match_id and rp.user_id = auth.uid()
  )
);
-- Players can only read their own response while round is open; everyone's after closed=true
create policy "responses_select_safe" on public.player_responses for select using (
  user_id = auth.uid() or exists (
    select 1 from public.match_questions mq
    join public.matches m on m.id = mq.match_id
    join public.room_players rp on rp.room_id = m.room_id
    where mq.match_id = match_id
      and mq.question_id = question_id
      and mq.closed = true
      and rp.user_id = auth.uid()
  )
);

-- Match Results: public read for leaderboards & H2H
create policy "match_results_select" on public.match_results for select using (true);

-- Achievements
create policy "achievements_read" on public.achievements for select using (true);
create policy "player_achievements_read" on public.player_achievements for select using (true);

-- Bookmarks: private to user
create policy "bookmarks_all_self" on public.bookmarked_questions for all using (user_id = auth.uid());

-- AI Usage: private to service role (no client access needed)
create policy "ai_usage_select_self" on public.ai_usage for select using (user_id = auth.uid());

-- Realtime Publication
alter publication supabase_realtime add table public.rooms;
alter publication supabase_realtime add table public.room_players;
alter publication supabase_realtime add table public.matches;
alter publication supabase_realtime add table public.match_questions;
alter publication supabase_realtime add table public.player_responses;
