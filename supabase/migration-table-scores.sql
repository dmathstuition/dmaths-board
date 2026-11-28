-- Group tables: each table's score (and where the points came from) is kept
-- with the class results. Run once in the Supabase SQL editor; safe to run
-- again. Only the server (service role) reads and writes this.
create table if not exists public.board_table_scores (
  session_id uuid not null references public.live_sessions(id) on delete cascade,
  plan_id text not null,                  -- one set of tables (a round of "Start groups")
  group_id text not null,
  name text not null default 'Group',
  emoji text,
  score integer not null default 0,
  parts jsonb not null default '{}'::jsonb, -- { t: teacher, g: games, q: quizzes }
  members jsonb not null default '[]'::jsonb, -- [{ id, name }]
  updated_at timestamptz not null default now(),
  primary key (session_id, plan_id, group_id)
);
alter table public.board_table_scores enable row level security;
