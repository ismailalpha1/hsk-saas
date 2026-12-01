create table if not exists public.user_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  username text,
  display_name text not null default '',
  discoverable boolean not null default false,
  league_opt_in boolean not null default false,
  streak integer not null default 0 check (streak >= 0),
  last_activity date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint user_profiles_username_format check (
    username is null or username ~ '^[a-z0-9_]{3,20}$'
  )
);
create unique index if not exists user_profiles_username_lower_idx
  on public.user_profiles (lower(username)) where username is not null;

create table if not exists public.user_friend_requests (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null references auth.users(id) on delete cascade,
  recipient_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined')),
  created_at timestamptz not null default now(),
  responded_at timestamptz,
  constraint user_friend_requests_not_self check (requester_id <> recipient_id)
);
create index if not exists user_friend_requests_recipient_idx
  on public.user_friend_requests (recipient_id, status);
create unique index if not exists user_friend_requests_active_pair_idx
  on public.user_friend_requests (least(requester_id, recipient_id), greatest(requester_id, recipient_id))
  where status in ('pending', 'accepted');

create table if not exists public.user_friend_challenges (
  id uuid primary key default gen_random_uuid(),
  challenger_id uuid not null references auth.users(id) on delete cascade,
  opponent_id uuid not null references auth.users(id) on delete cascade,
  question_count integer not null check (question_count between 1 and 20),
  status text not null default 'pending' check (status in ('pending', 'active', 'declined', 'complete')),
  created_at timestamptz not null default now(),
  constraint user_friend_challenges_not_self check (challenger_id <> opponent_id)
);
create index if not exists user_friend_challenges_participant_idx
  on public.user_friend_challenges (challenger_id, opponent_id, status);

create table if not exists public.user_friend_challenge_attempts (
  challenge_id uuid not null references public.user_friend_challenges(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  score integer not null check (score >= 0),
  total integer not null check (total > 0 and score <= total),
  completed_at timestamptz not null default now(),
  primary key (challenge_id, user_id)
);
alter table public.quiz_sessions
  add column if not exists friend_challenge_id uuid
    references public.user_friend_challenges(id) on delete set null;

create table if not exists public.user_study_groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(name) between 2 and 48),
  invite_code text not null unique,
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.user_study_group_members (
  group_id uuid not null references public.user_study_groups(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'member')),
  joined_at timestamptz not null default now(),
  primary key (group_id, user_id)
);

create table if not exists public.user_group_challenges (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.user_study_groups(id) on delete cascade,
  created_by uuid not null references auth.users(id) on delete cascade,
  title text not null check (length(title) between 3 and 64),
  target_reviews integer not null check (target_reviews between 10 and 10000),
  starts_on date not null default current_date,
  ends_on date not null,
  created_at timestamptz not null default now(),
  constraint user_group_challenges_date_range check (ends_on >= starts_on)
);

create table if not exists public.user_daily_activity (
  user_id uuid not null references auth.users(id) on delete cascade,
  activity_date date not null,
  reviews integer not null default 0,
  correct integer not null default 0,
  quizzes integer not null default 0,
  quiz_questions integer not null default 0,
  quiz_correct integer not null default 0,
  study_seconds integer not null default 0,
  review_xp integer not null default 0,
  xp integer not null default 0,
  mission_claimed boolean not null default false,
  primary key (user_id, activity_date),
  constraint user_daily_activity_counts_nonnegative check (
    reviews >= 0 and correct >= 0 and quizzes >= 0 and quiz_questions >= 0
    and quiz_correct >= 0 and study_seconds between 0 and 28800
    and review_xp between 0 and 60 and xp >= 0
  )
);
create index if not exists user_daily_activity_week_idx
  on public.user_daily_activity (activity_date, user_id);

create table if not exists public.user_study_events (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  activity_date date not null,
  event_type text not null check (event_type in ('review', 'quiz')),
  idempotency_key uuid,
  word_id integer references public.words(id) on delete cascade,
  quiz_id bigint references public.quiz_sessions(id) on delete cascade,
  quiz_mode text,
  correct boolean,
  score integer,
  total integer,
  xp_awarded integer not null default 0 check (xp_awarded >= 0),
  created_at timestamptz not null default now(),
  constraint user_study_events_shape check (
    (event_type = 'review' and idempotency_key is not null and word_id is not null
      and quiz_id is null and correct is not null)
    or
    (event_type = 'quiz' and quiz_id is not null and quiz_mode is not null
      and score is not null and total is not null and total > 0 and score between 0 and total)
  ),
  unique (user_id, idempotency_key),
  unique (user_id, quiz_id)
);
create index if not exists user_study_events_daily_review_idx
  on public.user_study_events (user_id, activity_date, word_id, correct)
  where event_type = 'review';
create index if not exists user_study_events_daily_quiz_idx
  on public.user_study_events (user_id, activity_date, quiz_mode)
  where event_type = 'quiz';

alter table public.user_profiles enable row level security;
alter table public.user_friend_requests enable row level security;
alter table public.user_friend_challenges enable row level security;
alter table public.user_friend_challenge_attempts enable row level security;
alter table public.user_study_groups enable row level security;
alter table public.user_study_group_members enable row level security;
alter table public.user_group_challenges enable row level security;
alter table public.user_daily_activity enable row level security;
alter table public.user_study_events enable row level security;

drop policy if exists "read own social profile" on public.user_profiles;
create policy "read own social profile" on public.user_profiles
  for select using (auth.uid() = user_id);
drop policy if exists "read own friend requests" on public.user_friend_requests;
create policy "read own friend requests" on public.user_friend_requests
  for select using (auth.uid() = requester_id or auth.uid() = recipient_id);
drop policy if exists "read own friend challenges" on public.user_friend_challenges;
create policy "read own friend challenges" on public.user_friend_challenges
  for select using (auth.uid() = challenger_id or auth.uid() = opponent_id);
drop policy if exists "read own friend challenge attempts" on public.user_friend_challenge_attempts;
create policy "read own friend challenge attempts" on public.user_friend_challenge_attempts
  for select using (auth.uid() = user_id);
drop policy if exists "read member study groups" on public.user_study_groups;
create policy "read member study groups" on public.user_study_groups
  for select using (exists (
    select 1 from public.user_study_group_members m
    where m.group_id = id and m.user_id = auth.uid()
  ));
drop policy if exists "read own group memberships" on public.user_study_group_members;
create policy "read own group memberships" on public.user_study_group_members
  for select using (auth.uid() = user_id);
drop policy if exists "read member group challenges" on public.user_group_challenges;
create policy "read member group challenges" on public.user_group_challenges
  for select using (exists (
    select 1 from public.user_study_group_members m
    where m.group_id = user_group_challenges.group_id and m.user_id = auth.uid()
  ));
drop policy if exists "read own daily activity" on public.user_daily_activity;
create policy "read own daily activity" on public.user_daily_activity
  for select using (auth.uid() = user_id);
drop policy if exists "read own study events" on public.user_study_events;
create policy "read own study events" on public.user_study_events
  for select using (auth.uid() = user_id);

drop policy if exists "own sessions" on public.quiz_sessions;
drop policy if exists "read own quiz sessions" on public.quiz_sessions;
create policy "read own quiz sessions" on public.quiz_sessions
  for select using (auth.uid() = user_id);
drop policy if exists "insert own quiz sessions" on public.quiz_sessions;
create policy "insert own quiz sessions" on public.quiz_sessions
  for insert with check (auth.uid() = user_id);

grant select on public.user_profiles, public.user_friend_requests,
  public.user_friend_challenges, public.user_friend_challenge_attempts,
  public.user_study_groups, public.user_study_group_members, public.user_group_challenges,
  public.user_daily_activity, public.user_study_events to authenticated;
revoke insert, update, delete on public.user_profiles, public.user_friend_requests,
  public.user_friend_challenges, public.user_friend_challenge_attempts,
  public.user_study_groups, public.user_study_group_members, public.user_group_challenges,
  public.user_daily_activity, public.user_study_events from anon, authenticated;
revoke all on public.user_profiles, public.user_friend_requests,
  public.user_friend_challenges, public.user_friend_challenge_attempts,
  public.user_study_groups, public.user_study_group_members, public.user_group_challenges,
  public.user_daily_activity, public.user_study_events from anon;
revoke update, delete on public.quiz_sessions from anon, authenticated;
grant select on public.user_profiles, public.user_friend_requests,
  public.user_friend_challenges, public.user_friend_challenge_attempts,
  public.user_study_groups, public.user_study_group_members, public.user_group_challenges,
  public.user_daily_activity, public.user_study_events to authenticated;

create or replace function public.get_my_social_profile()
returns table (
  username text,
  display_name text,
  discoverable boolean,
  league_opt_in boolean,
  streak integer
)
language plpgsql
security definer
set search_path = public
as $$
declare
  current_user_id uuid := auth.uid();
begin
  if current_user_id is null then
    raise exception 'Authentication required';
  end if;

  insert into public.user_profiles (user_id)
    values (current_user_id) on conflict (user_id) do nothing;

  return query
    select p.username, p.display_name, p.discoverable, p.league_opt_in, p.streak
    from public.user_profiles p where p.user_id = current_user_id;
end;
$$;

create or replace function public.save_my_social_profile(
  p_username text,
  p_display_name text,
  p_discoverable boolean,
  p_league_opt_in boolean
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  current_user_id uuid := auth.uid();
  normalized_username text := lower(btrim(coalesce(p_username, '')));
  normalized_display_name text := btrim(coalesce(p_display_name, ''));
begin
  if current_user_id is null then
    raise exception 'Authentication required';
  end if;
  if normalized_username !~ '^[a-z0-9_]{3,20}$' then
    raise exception 'Username must be 3-20 characters using lowercase letters, numbers, or underscores';
  end if;
  if length(normalized_display_name) > 40 then
    raise exception 'Display name must be 40 characters or fewer';
  end if;

  insert into public.user_profiles (user_id, username, display_name, discoverable, league_opt_in)
    values (current_user_id, normalized_username, normalized_display_name, p_discoverable, p_league_opt_in)
  on conflict (user_id) do update set
    username = excluded.username,
    display_name = excluded.display_name,
    discoverable = excluded.discoverable,
    league_opt_in = excluded.league_opt_in,
    updated_at = now();
exception when unique_violation then
  raise exception 'That username is already in use';
end;
$$;

create or replace function public.send_friend_request(p_username text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  current_user_id uuid := auth.uid();
  target_user_id uuid;
  request_id uuid;
begin
  if current_user_id is null then
    raise exception 'Authentication required';
  end if;

  select p.user_id into target_user_id
  from public.user_profiles p
  where p.username = lower(btrim(coalesce(p_username, '')))
    and p.discoverable = true;
  if target_user_id is null then
    raise exception 'Username was not found or is not discoverable';
  end if;
  if target_user_id = current_user_id then
    raise exception 'You cannot add yourself';
  end if;
  if exists (
    select 1 from public.user_friend_requests r
    where r.status = 'accepted'
      and ((r.requester_id = current_user_id and r.recipient_id = target_user_id)
        or (r.requester_id = target_user_id and r.recipient_id = current_user_id))
  ) then
    raise exception 'You are already friends';
  end if;
  if exists (
    select 1 from public.user_friend_requests r
    where r.status = 'pending'
      and ((r.requester_id = current_user_id and r.recipient_id = target_user_id)
        or (r.requester_id = target_user_id and r.recipient_id = current_user_id))
  ) then
    raise exception 'A friend request is already pending';
  end if;

  insert into public.user_friend_requests (requester_id, recipient_id)
    values (current_user_id, target_user_id)
    returning id into request_id;
  return request_id;
end;
$$;

create or replace function public.respond_to_friend_request(p_request_id uuid, p_accept boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  current_user_id uuid := auth.uid();
  changed_rows integer;
begin
  if current_user_id is null then
    raise exception 'Authentication required';
  end if;

  update public.user_friend_requests
  set status = case when p_accept then 'accepted' else 'declined' end,
      responded_at = now()
  where id = p_request_id and recipient_id = current_user_id and status = 'pending';
  get diagnostics changed_rows = row_count;
  if changed_rows = 0 then
    raise exception 'Friend request not found or already handled';
  end if;
end;
$$;

create or replace function public.get_friend_requests()
returns table (
  request_id uuid,
  username text,
  display_name text,
  incoming boolean
)
language sql
security definer
set search_path = public
as $$
  select r.id,
    coalesce(p.username, ''),
    coalesce(nullif(p.display_name, ''), p.username, 'Learner'),
    r.recipient_id = auth.uid()
  from public.user_friend_requests r
  join public.user_profiles p
    on p.user_id = case when r.recipient_id = auth.uid() then r.requester_id else r.recipient_id end
  where r.status = 'pending'
    and (r.requester_id = auth.uid() or r.recipient_id = auth.uid())
  order by r.created_at desc;
$$;

create or replace function public.get_social_friends()
returns table (
  user_id uuid,
  username text,
  display_name text,
  streak integer,
  weekly_xp bigint,
  league_opt_in boolean,
  is_self boolean
)
language sql
security definer
set search_path = public
as $$
  with current_user_row as (
    select auth.uid() as user_id
  ),
  friend_ids as (
    select case when r.requester_id = c.user_id then r.recipient_id else r.requester_id end as user_id
    from public.user_friend_requests r cross join current_user_row c
    where r.status = 'accepted' and (r.requester_id = c.user_id or r.recipient_id = c.user_id)
    union
    select user_id from current_user_row
  ),
  weekly as (
    select a.user_id, sum(a.xp)::bigint as xp
    from public.user_daily_activity a
    where a.activity_date >= current_date - 6 and a.activity_date <= current_date
    group by a.user_id
  )
  select p.user_id, coalesce(p.username, ''),
    coalesce(nullif(p.display_name, ''), p.username, 'Learner'),
    p.streak,
    case when p.league_opt_in then coalesce(w.xp, 0) else 0 end,
    p.league_opt_in,
    p.user_id = auth.uid()
  from friend_ids f
  join public.user_profiles p on p.user_id = f.user_id
  left join weekly w on w.user_id = p.user_id
  order by (p.user_id = auth.uid()) desc, p.league_opt_in desc, coalesce(w.xp, 0) desc;
$$;

create or replace function public.create_friend_challenge(p_friend_user_id uuid, p_question_count integer default 20)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  current_user_id uuid := auth.uid();
  challenge_id uuid;
begin
  if current_user_id is null then
    raise exception 'Authentication required';
  end if;
  if p_question_count is null or p_question_count < 1 or p_question_count > 20 then
    raise exception 'Challenge must contain between 1 and 20 questions';
  end if;
  if not exists (
    select 1 from public.user_friend_requests r
    where r.status = 'accepted'
      and ((r.requester_id = current_user_id and r.recipient_id = p_friend_user_id)
        or (r.requester_id = p_friend_user_id and r.recipient_id = current_user_id))
  ) then
    raise exception 'Challenges are limited to accepted friends';
  end if;

  insert into public.user_friend_challenges (challenger_id, opponent_id, question_count)
    values (current_user_id, p_friend_user_id, p_question_count)
    returning id into challenge_id;
  return challenge_id;
end;
$$;

create or replace function public.respond_to_friend_challenge(p_challenge_id uuid, p_accept boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  current_user_id uuid := auth.uid();
  changed_rows integer;
begin
  if current_user_id is null then
    raise exception 'Authentication required';
  end if;
  update public.user_friend_challenges
  set status = case when p_accept then 'active' else 'declined' end
  where id = p_challenge_id and opponent_id = current_user_id and status = 'pending';
  get diagnostics changed_rows = row_count;
  if changed_rows = 0 then
    raise exception 'Challenge not found or already handled';
  end if;
end;
$$;

create or replace function public.record_friend_challenge_attempt(
  p_challenge_id uuid,
  p_quiz_id bigint
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  current_user_id uuid := auth.uid();
  requested_count integer;
  current_status text;
  saved_score integer;
  saved_total integer;
  saved_challenge_id uuid;
  saved_mode text;
  changed_rows integer;
begin
  if current_user_id is null then
    raise exception 'Authentication required';
  end if;
  select c.question_count, c.status into requested_count, current_status
  from public.user_friend_challenges c
  where c.id = p_challenge_id
    and (c.challenger_id = current_user_id or c.opponent_id = current_user_id);
  if current_status is distinct from 'active' or requested_count is null then
    raise exception 'Challenge is not active';
  end if;
  select q.score, q.total, q.friend_challenge_id, q.mode
    into saved_score, saved_total, saved_challenge_id, saved_mode
  from public.quiz_sessions q
  where q.id = p_quiz_id and q.user_id = current_user_id;
  if saved_challenge_id is distinct from p_challenge_id or saved_mode <> 'meaning'
    or saved_total is distinct from requested_count or saved_score is null
    or saved_score < 0 or saved_score > saved_total then
    raise exception 'Challenge result is invalid';
  end if;

  insert into public.user_friend_challenge_attempts (challenge_id, user_id, score, total)
    values (p_challenge_id, current_user_id, saved_score, saved_total)
    on conflict (challenge_id, user_id) do nothing;
  get diagnostics changed_rows = row_count;
  if changed_rows = 0 then
    raise exception 'Your challenge result has already been submitted';
  end if;

  if (select count(*) from public.user_friend_challenge_attempts a where a.challenge_id = p_challenge_id) = 2 then
    update public.user_friend_challenges set status = 'complete' where id = p_challenge_id;
  end if;
end;
$$;

create or replace function public.get_social_challenges()
returns table (
  challenge_id uuid,
  opponent_username text,
  opponent_name text,
  is_challenger boolean,
  question_count integer,
  status text,
  my_score integer,
  other_score integer,
  created_at timestamptz
)
language sql
security definer
set search_path = public
as $$
  select c.id,
    coalesce(opponent.username, ''),
    coalesce(nullif(opponent.display_name, ''), opponent.username, 'Learner'),
    c.challenger_id = auth.uid(),
    c.question_count,
    case when c.status = 'active' and mine.score is not null and theirs.score is not null
      then 'complete' else c.status end,
    mine.score,
    theirs.score,
    c.created_at
  from public.user_friend_challenges c
  join public.user_profiles opponent
    on opponent.user_id = case when c.challenger_id = auth.uid() then c.opponent_id else c.challenger_id end
  left join public.user_friend_challenge_attempts mine
    on mine.challenge_id = c.id and mine.user_id = auth.uid()
  left join public.user_friend_challenge_attempts theirs
    on theirs.challenge_id = c.id and theirs.user_id <> auth.uid()
  where c.challenger_id = auth.uid() or c.opponent_id = auth.uid()
  order by c.created_at desc
  limit 50;
$$;

create or replace function public.create_study_group(p_name text)
returns table (group_id uuid, invite_code text)
language plpgsql
security definer
set search_path = public
as $$
declare
  current_user_id uuid := auth.uid();
  new_group_id uuid;
  new_invite_code text;
  normalized_name text := btrim(coalesce(p_name, ''));
begin
  if current_user_id is null then
    raise exception 'Authentication required';
  end if;
  if length(normalized_name) < 2 or length(normalized_name) > 48 then
    raise exception 'Group name must be 2-48 characters';
  end if;

  new_invite_code := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12));
  insert into public.user_study_groups (name, invite_code, created_by)
    values (normalized_name, new_invite_code, current_user_id)
    returning id into new_group_id;
  insert into public.user_study_group_members (group_id, user_id, role)
    values (new_group_id, current_user_id, 'owner');
  return query select new_group_id, new_invite_code;
end;
$$;

create or replace function public.join_study_group(p_invite_code text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  current_user_id uuid := auth.uid();
  target_group_id uuid;
  member_count integer;
begin
  if current_user_id is null then
    raise exception 'Authentication required';
  end if;
  select g.id into target_group_id from public.user_study_groups g
    where g.invite_code = upper(btrim(coalesce(p_invite_code, '')));
  if target_group_id is null then
    raise exception 'Invite code was not found';
  end if;
  if exists (
    select 1 from public.user_study_group_members m
    where m.group_id = target_group_id and m.user_id = current_user_id
  ) then
    return;
  end if;
  select count(*) into member_count from public.user_study_group_members m
    where m.group_id = target_group_id;
  if member_count >= 50 then
    raise exception 'This study group is full';
  end if;
  insert into public.user_study_group_members (group_id, user_id)
    values (target_group_id, current_user_id);
end;
$$;

create or replace function public.get_my_study_groups()
returns table (
  group_id uuid,
  name text,
  invite_code text,
  member_count bigint
)
language sql
security definer
set search_path = public
as $$
  select g.id, g.name, g.invite_code, count(m.user_id)
  from public.user_study_group_members mine
  join public.user_study_groups g on g.id = mine.group_id
  join public.user_study_group_members m on m.group_id = g.id
  where mine.user_id = auth.uid()
  group by g.id, g.name, g.invite_code, g.created_at
  order by g.created_at desc;
$$;

create or replace function public.create_group_challenge(
  p_group_id uuid,
  p_title text,
  p_target_reviews integer,
  p_duration_days integer default 7
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  current_user_id uuid := auth.uid();
  challenge_id uuid;
  normalized_title text := btrim(coalesce(p_title, ''));
begin
  if current_user_id is null then
    raise exception 'Authentication required';
  end if;
  if not exists (
    select 1 from public.user_study_group_members m
    where m.group_id = p_group_id and m.user_id = current_user_id
  ) then
    raise exception 'Only group members can create community challenges';
  end if;
  if length(normalized_title) < 3 or length(normalized_title) > 64 then
    raise exception 'Challenge title must be 3-64 characters';
  end if;
  if p_target_reviews is null or p_target_reviews < 10 or p_target_reviews > 10000
    or p_duration_days is null or p_duration_days < 1 or p_duration_days > 30 then
    raise exception 'Challenge goal or duration is outside allowed limits';
  end if;

  insert into public.user_group_challenges
    (group_id, created_by, title, target_reviews, starts_on, ends_on)
  values (
    p_group_id, current_user_id, normalized_title, p_target_reviews,
    current_date, current_date + p_duration_days - 1
  )
  returning id into challenge_id;
  return challenge_id;
end;
$$;

create or replace function public.get_group_challenges()
returns table (
  challenge_id uuid,
  group_id uuid,
  group_name text,
  title text,
  target_reviews integer,
  progress_reviews bigint,
  starts_on date,
  ends_on date,
  member_count bigint
)
language sql
security definer
set search_path = public
as $$
  select c.id, g.id, g.name, c.title, c.target_reviews,
    coalesce(sum(a.reviews), 0)::bigint, c.starts_on, c.ends_on, count(distinct m.user_id)
  from public.user_group_challenges c
  join public.user_study_groups g on g.id = c.group_id
  join public.user_study_group_members mine on mine.group_id = g.id and mine.user_id = auth.uid()
  join public.user_study_group_members m on m.group_id = g.id
  left join public.user_daily_activity a on a.user_id = m.user_id
    and a.activity_date between c.starts_on and least(current_date, c.ends_on)
  group by c.id, g.id, g.name, c.created_at
  order by c.created_at desc
  limit 50;
$$;

create or replace function public.record_review_activity(
  p_event_id uuid,
  p_word_id integer,
  p_correct boolean
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  current_user_id uuid := auth.uid();
  today_utc date := (now() at time zone 'utc')::date;
  inserted_id bigint;
  review_points integer := 0;
  current_reviews integer;
  mission_already_claimed boolean;
begin
  if current_user_id is null then
    raise exception 'Authentication required';
  end if;
  if p_event_id is null or p_word_id is null or p_correct is null then
    raise exception 'Review event is incomplete';
  end if;
  if not exists (
    select 1 from public.user_word_progress p
    where p.user_id = current_user_id and p.word_id = p_word_id
  ) then
    raise exception 'Word progress must be saved before recording activity';
  end if;

  insert into public.user_study_events
    (user_id, activity_date, event_type, idempotency_key, word_id, correct)
  values (current_user_id, today_utc, 'review', p_event_id, p_word_id, p_correct)
  on conflict (user_id, idempotency_key) do nothing
  returning id into inserted_id;
  if inserted_id is null then
    return;
  end if;

  insert into public.user_daily_activity (user_id, activity_date)
    values (current_user_id, today_utc) on conflict do nothing;

  if p_correct and not exists (
    select 1 from public.user_study_events e
    where e.user_id = current_user_id and e.activity_date = today_utc
      and e.event_type = 'review' and e.word_id = p_word_id
      and e.correct = true and e.id <> inserted_id
  ) then
    select least(
      case when p.reviews = 1 then 5 else 3 end,
      greatest(0, 60 - a.review_xp)
    ) into review_points
    from public.user_daily_activity a
    join public.user_word_progress p on p.user_id = a.user_id and p.word_id = p_word_id
    where a.user_id = current_user_id and a.activity_date = today_utc;
    review_points := coalesce(review_points, 0);
  end if;

  update public.user_daily_activity a
  set reviews = a.reviews + 1,
      correct = a.correct + case when p_correct then 1 else 0 end,
      review_xp = a.review_xp + review_points,
      xp = a.xp + review_points
  where a.user_id = current_user_id and a.activity_date = today_utc
  returning a.reviews, a.mission_claimed into current_reviews, mission_already_claimed;

  if current_reviews >= 10 and not mission_already_claimed then
    update public.user_daily_activity
      set mission_claimed = true, xp = xp + 25
    where user_id = current_user_id and activity_date = today_utc;
  end if;

  insert into public.user_profiles (user_id) values (current_user_id)
    on conflict (user_id) do nothing;
  update public.user_profiles p set
    streak = case
      when p.last_activity = today_utc then p.streak
      when p.last_activity = today_utc - 1 then p.streak + 1
      else 1
    end,
    last_activity = today_utc,
    updated_at = now()
  where p.user_id = current_user_id;
end;
$$;

create or replace function public.record_quiz_activity(p_quiz_id bigint)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  current_user_id uuid := auth.uid();
  today_utc date := (now() at time zone 'utc')::date;
  saved_mode text;
  saved_score integer;
  saved_total integer;
  inserted_id bigint;
  quiz_points integer := 0;
begin
  if current_user_id is null then
    raise exception 'Authentication required';
  end if;
  select q.mode, q.score, q.total into saved_mode, saved_score, saved_total
  from public.quiz_sessions q
  where q.id = p_quiz_id and q.user_id = current_user_id;
  if saved_mode not in ('meaning', 'pinyin', 'listening', 'sentence')
     or saved_total is null or saved_total <= 0
     or saved_score is null or saved_score < 0 or saved_score > saved_total then
    raise exception 'Quiz result is invalid';
  end if;

  insert into public.user_study_events
    (user_id, activity_date, event_type, quiz_id, quiz_mode, score, total)
  values (current_user_id, today_utc, 'quiz', p_quiz_id, saved_mode, saved_score, saved_total)
  on conflict (user_id, quiz_id) do nothing
  returning id into inserted_id;
  if inserted_id is null then
    return;
  end if;

  insert into public.user_daily_activity (user_id, activity_date)
    values (current_user_id, today_utc) on conflict do nothing;
  if saved_score::numeric / saved_total >= 0.6 and not exists (
    select 1 from public.user_study_events e
    where e.user_id = current_user_id and e.activity_date = today_utc
      and e.event_type = 'quiz' and e.quiz_mode = saved_mode
      and e.score::numeric / e.total >= 0.6 and e.id <> inserted_id
  ) then
    quiz_points := 20;
  end if;

  update public.user_daily_activity a
  set quizzes = a.quizzes + 1,
      quiz_questions = a.quiz_questions + saved_total,
      quiz_correct = a.quiz_correct + saved_score,
      xp = a.xp + quiz_points
  where a.user_id = current_user_id and a.activity_date = today_utc;

  insert into public.user_profiles (user_id) values (current_user_id)
    on conflict (user_id) do nothing;
  update public.user_profiles p set
    streak = case
      when p.last_activity = today_utc then p.streak
      when p.last_activity = today_utc - 1 then p.streak + 1
      else 1
    end,
    last_activity = today_utc,
    updated_at = now()
  where p.user_id = current_user_id;
end;
$$;

create or replace function public.record_study_seconds(p_seconds integer)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  current_user_id uuid := auth.uid();
  today_utc date := (now() at time zone 'utc')::date;
begin
  if current_user_id is null then
    raise exception 'Authentication required';
  end if;
  if p_seconds is null or p_seconds <= 0 then
    return;
  end if;
  insert into public.user_daily_activity as daily (user_id, activity_date, study_seconds)
  values (current_user_id, today_utc, least(p_seconds, 1800))
  on conflict (user_id, activity_date) do update
    set study_seconds = least(28800, daily.study_seconds + least(p_seconds, 1800));
end;
$$;

revoke all on function public.get_my_social_profile() from public, anon;
revoke all on function public.save_my_social_profile(text, text, boolean, boolean) from public, anon;
revoke all on function public.send_friend_request(text) from public, anon;
revoke all on function public.respond_to_friend_request(uuid, boolean) from public, anon;
revoke all on function public.get_friend_requests() from public, anon;
revoke all on function public.get_social_friends() from public, anon;
revoke all on function public.create_friend_challenge(uuid, integer) from public, anon;
revoke all on function public.respond_to_friend_challenge(uuid, boolean) from public, anon;
revoke all on function public.record_friend_challenge_attempt(uuid, bigint) from public, anon;
revoke all on function public.get_social_challenges() from public, anon;
revoke all on function public.create_study_group(text) from public, anon;
revoke all on function public.join_study_group(text) from public, anon;
revoke all on function public.get_my_study_groups() from public, anon;
revoke all on function public.create_group_challenge(uuid, text, integer, integer) from public, anon;
revoke all on function public.get_group_challenges() from public, anon;
revoke all on function public.record_review_activity(uuid, integer, boolean) from public, anon;
revoke all on function public.record_quiz_activity(bigint) from public, anon;
revoke all on function public.record_study_seconds(integer) from public, anon;

grant execute on function public.get_my_social_profile() to authenticated;
grant execute on function public.save_my_social_profile(text, text, boolean, boolean) to authenticated;
grant execute on function public.send_friend_request(text) to authenticated;
grant execute on function public.respond_to_friend_request(uuid, boolean) to authenticated;
grant execute on function public.get_friend_requests() to authenticated;
grant execute on function public.get_social_friends() to authenticated;
grant execute on function public.create_friend_challenge(uuid, integer) to authenticated;
grant execute on function public.respond_to_friend_challenge(uuid, boolean) to authenticated;
grant execute on function public.record_friend_challenge_attempt(uuid, bigint) to authenticated;
grant execute on function public.get_social_challenges() to authenticated;
grant execute on function public.create_study_group(text) to authenticated;
grant execute on function public.join_study_group(text) to authenticated;
grant execute on function public.get_my_study_groups() to authenticated;
grant execute on function public.create_group_challenge(uuid, text, integer, integer) to authenticated;
grant execute on function public.get_group_challenges() to authenticated;
grant execute on function public.record_review_activity(uuid, integer, boolean) to authenticated;
grant execute on function public.record_quiz_activity(bigint) to authenticated;
grant execute on function public.record_study_seconds(integer) to authenticated;
