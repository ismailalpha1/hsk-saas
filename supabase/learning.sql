create table if not exists public.user_learning_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  current_hsk_level smallint not null default 1 check (current_hsk_level between 1 and 6),
  interface_language text not null default 'en' check (interface_language in ('en', 'ar', 'fr')),
  onboarding_completed_at timestamptz,
  updated_at timestamptz not null default now()
);

create table if not exists public.user_lesson_progress (
  user_id uuid not null references auth.users(id) on delete cascade,
  lesson_id text not null check (length(lesson_id) between 1 and 100),
  completed_at timestamptz not null default now(),
  score integer,
  total integer,
  updated_at timestamptz not null default now(),
  primary key (user_id, lesson_id),
  constraint user_lesson_progress_assessment_score check (
    (score is null and total is null)
    or (score is not null and total is not null and total > 0 and score between 0 and total)
  )
);

create table if not exists public.user_review_events (
  user_id uuid not null references auth.users(id) on delete cascade,
  event_id uuid not null,
  word_id integer not null references public.words(id) on delete cascade,
  rating text not null check (rating in ('again', 'hard', 'good', 'easy')),
  created_at timestamptz not null default now(),
  primary key (user_id, event_id)
);

alter table public.user_learning_settings enable row level security;
alter table public.user_lesson_progress enable row level security;
alter table public.user_review_events enable row level security;

drop policy if exists "own learning settings" on public.user_learning_settings;
create policy "own learning settings" on public.user_learning_settings
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "own lesson progress" on public.user_lesson_progress;
create policy "own lesson progress" on public.user_lesson_progress
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

revoke all on public.user_learning_settings, public.user_lesson_progress from anon;
grant select, insert, update, delete on public.user_learning_settings, public.user_lesson_progress to authenticated;
revoke all on public.user_review_events from public, anon, authenticated;

create or replace function public.record_word_review(
  p_word_id integer,
  p_rating text,
  p_event_id uuid
)
returns table (
  ease real,
  interval_days integer,
  next_review timestamptz,
  reviews integer,
  correct integer,
  incorrect integer,
  first_reviewed_at timestamptz,
  last_reviewed_at timestamptz
)
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_user_id uuid := auth.uid();
  v_card public.user_word_progress%rowtype;
  v_saved_event public.user_review_events%rowtype;
  v_inserted_event uuid;
  v_ease real;
  v_interval integer;
  v_next_review timestamptz;
  v_correct integer;
  v_incorrect integer;
  v_now timestamptz := now();
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;
  if p_word_id is null or p_rating is null or p_event_id is null
    or p_rating not in ('again', 'hard', 'good', 'easy') then
    raise exception 'Invalid word review';
  end if;
  if not exists (select 1 from public.words where id = p_word_id) then
    raise exception 'Word not found';
  end if;

  insert into public.user_review_events (user_id, event_id, word_id, rating)
    values (v_user_id, p_event_id, p_word_id, p_rating)
    on conflict (user_id, event_id) do nothing
    returning event_id into v_inserted_event;
  if v_inserted_event is null then
    select * into v_saved_event
    from public.user_review_events e
    where e.user_id = v_user_id and e.event_id = p_event_id;
    if v_saved_event.word_id <> p_word_id or v_saved_event.rating <> p_rating then
      raise exception 'Review event does not match the saved event';
    end if;
    return query
      select p.ease, p.interval_days, p.next_review, p.reviews, p.correct, p.incorrect,
        p.first_reviewed_at, p.last_reviewed_at
      from public.user_word_progress p
      where p.user_id = v_user_id and p.word_id = p_word_id;
    return;
  end if;

  insert into public.user_word_progress (user_id, word_id)
    values (v_user_id, p_word_id)
    on conflict (user_id, word_id) do nothing;

  select * into v_card
  from public.user_word_progress
  where user_id = v_user_id and word_id = p_word_id
  for update;

  v_ease := v_card.ease;
  v_interval := v_card.interval_days;
  v_correct := v_card.correct;
  v_incorrect := v_card.incorrect;

  if p_rating = 'again' then
    v_ease := greatest(1.3, v_ease - 0.2);
    v_interval := 0;
    v_next_review := v_now + interval '10 minutes';
    v_incorrect := v_incorrect + 1;
  else
    v_correct := v_correct + 1;
    if p_rating = 'hard' then
      v_ease := greatest(1.3, v_ease - 0.15);
      v_interval := greatest(1, round(greatest(v_interval, 1) * 1.2)::integer);
    elsif p_rating = 'easy' then
      v_ease := v_ease + 0.15;
      v_interval := case when v_interval = 0 then 4
        else greatest(1, round(v_interval * v_ease * 1.3)::integer) end;
    else
      v_ease := v_ease + 0.05;
      v_interval := case when v_interval = 0 then 1
        when v_interval = 1 then 3
        else greatest(1, round(v_interval * v_ease)::integer) end;
    end if;
    v_next_review := v_now + make_interval(days => v_interval);
  end if;

  update public.user_word_progress
  set ease = v_ease,
      interval_days = v_interval,
      next_review = v_next_review,
      reviews = v_card.reviews + 1,
      correct = v_correct,
      incorrect = v_incorrect,
      first_reviewed_at = coalesce(v_card.first_reviewed_at, v_now),
      last_reviewed_at = v_now
  where user_id = v_user_id and word_id = p_word_id;

  return query
    select p.ease, p.interval_days, p.next_review, p.reviews, p.correct, p.incorrect,
      p.first_reviewed_at, p.last_reviewed_at
    from public.user_word_progress p
    where p.user_id = v_user_id and p.word_id = p_word_id;
end;
$$;

revoke all on function public.record_word_review(integer, text, uuid) from public, anon;
grant execute on function public.record_word_review(integer, text, uuid) to authenticated;
