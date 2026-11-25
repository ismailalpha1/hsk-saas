create table words (
  id int primary key, hanzi text not null, pinyin text not null,
  level smallint not null check (level between 1 and 9), audio_url text);
create index on words (level);

create table word_translations (
  word_id int references words(id) on delete cascade, lang text not null, meaning text not null,
  example_zh text, example_translated text, primary key (word_id, lang));

create table user_word_progress (
  user_id uuid references auth.users on delete cascade, word_id int references words(id) on delete cascade,
  ease real not null default 2.5, interval_days int not null default 0, next_review timestamptz not null default now(),
  reviews int not null default 0, correct int not null default 0, incorrect int not null default 0,
  first_reviewed_at timestamptz, last_reviewed_at timestamptz,
  primary key (user_id, word_id));
create index on user_word_progress (user_id, next_review);

create table user_vocabulary (
  user_id uuid references auth.users on delete cascade, word_id int references words(id) on delete cascade,
  is_favorite boolean not null default false, note text not null default '',
  updated_at timestamptz not null default now(), primary key (user_id, word_id));

create table quiz_sessions (
  id bigint generated always as identity primary key, user_id uuid references auth.users on delete cascade,
  mode text, level smallint, score int, total int not null default 10, created_at timestamptz default now());

alter table words enable row level security;
alter table word_translations enable row level security;
alter table user_word_progress enable row level security;
alter table user_vocabulary enable row level security;
alter table quiz_sessions enable row level security;
create policy "read words" on words for select using (true);
create policy "read translations" on word_translations for select using (true);
create policy "own progress" on user_word_progress for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own vocabulary" on user_vocabulary for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own sessions" on quiz_sessions for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
