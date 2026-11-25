alter table public.user_word_progress
  add column if not exists reviews int not null default 0,
  add column if not exists correct int not null default 0,
  add column if not exists incorrect int not null default 0,
  add column if not exists first_reviewed_at timestamptz,
  add column if not exists last_reviewed_at timestamptz;

alter table public.quiz_sessions
  add column if not exists total int not null default 10;

create table if not exists public.user_vocabulary (
  user_id uuid not null references auth.users on delete cascade,
  word_id int not null references public.words(id) on delete cascade,
  is_favorite boolean not null default false,
  note text not null default '',
  updated_at timestamptz not null default now(),
  primary key (user_id, word_id)
);

alter table public.user_vocabulary enable row level security;
drop policy if exists "own vocabulary" on public.user_vocabulary;
create policy "own vocabulary" on public.user_vocabulary
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
