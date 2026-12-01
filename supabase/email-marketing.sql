create table if not exists public.email_marketing_leads (
  id uuid primary key default gen_random_uuid(),
  email text not null unique check (email = lower(btrim(email))),
  locale text not null default 'en' check (locale in ('en', 'fr', 'ar')),
  source text not null,
  tags text[] not null default '{}',
  registered_user_id uuid references auth.users(id) on delete set null,
  registered_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.email_marketing_subscriptions (
  lead_id uuid primary key references public.email_marketing_leads(id) on delete cascade,
  status text not null check (status in ('subscribed', 'unsubscribed')),
  consented_at timestamptz not null,
  consent_source text not null,
  consent_locale text not null check (consent_locale in ('en', 'fr', 'ar')),
  consent_policy_version text not null,
  unsubscribed_at timestamptz,
  unsubscribe_token_hash text unique,
  updated_at timestamptz not null default now(),
  check ((status = 'subscribed' and unsubscribed_at is null)
    or (status = 'unsubscribed' and unsubscribed_at is not null))
);

create table if not exists public.email_marketing_consent_events (
  id bigint generated always as identity primary key,
  lead_id uuid not null references public.email_marketing_leads(id) on delete cascade,
  action text not null check (action in ('granted', 'withdrawn')),
  source text not null,
  locale text not null check (locale in ('en', 'fr', 'ar')),
  policy_version text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.email_marketing_outbox (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references public.email_marketing_leads(id) on delete cascade,
  message_class text not null check (message_class in ('transactional', 'marketing', 'provider_command')),
  job_kind text not null check (job_kind in (
    'starter_pack', 'nurture', 'unsubscribe', 'exit_nurture', 'sync_marketing_contact'
  )),
  template_key text,
  sequence_key text,
  sequence_step integer,
  scheduled_for timestamptz not null default now(),
  status text not null default 'queued' check (status in (
    'queued', 'processing', 'sent', 'delivered', 'clicked', 'failed', 'cancelled'
  )),
  attempt_count integer not null default 0 check (attempt_count >= 0),
  provider_id text,
  provider_message_id text,
  idempotency_key text not null,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (lead_id, idempotency_key),
  check (
    (job_kind = 'nurture' and message_class = 'marketing'
      and template_key is not null and sequence_key is not null and sequence_step is not null)
    or job_kind <> 'nurture'
  )
);
create index if not exists email_marketing_outbox_due_idx
  on public.email_marketing_outbox (scheduled_for, created_at)
  where status = 'queued';
create unique index if not exists email_marketing_outbox_provider_message_idx
  on public.email_marketing_outbox (provider_id, provider_message_id)
  where provider_message_id is not null;

create table if not exists public.email_marketing_provider_events (
  id bigint generated always as identity primary key,
  provider_id text not null,
  provider_event_id text not null,
  event_type text not null check (event_type in ('delivered', 'clicked', 'bounced', 'unsubscribed')),
  provider_message_id text,
  lead_id uuid references public.email_marketing_leads(id) on delete set null,
  occurred_at timestamptz not null,
  received_at timestamptz not null default now(),
  unique (provider_id, provider_event_id)
);

create table if not exists public.email_marketing_lead_rate_limits (
  bucket_key text not null,
  window_start timestamptz not null,
  request_count integer not null check (request_count > 0),
  primary key (bucket_key, window_start)
);
create index if not exists email_marketing_lead_rate_limits_window_idx
  on public.email_marketing_lead_rate_limits (window_start);

alter table public.email_marketing_leads enable row level security;
alter table public.email_marketing_subscriptions enable row level security;
alter table public.email_marketing_consent_events enable row level security;
alter table public.email_marketing_outbox enable row level security;
alter table public.email_marketing_provider_events enable row level security;
alter table public.email_marketing_lead_rate_limits enable row level security;

revoke all on public.email_marketing_leads,
  public.email_marketing_subscriptions,
  public.email_marketing_consent_events,
  public.email_marketing_outbox,
  public.email_marketing_provider_events,
  public.email_marketing_lead_rate_limits
from public, anon, authenticated;
grant select, insert, update, delete on public.email_marketing_leads,
  public.email_marketing_subscriptions,
  public.email_marketing_consent_events,
  public.email_marketing_outbox,
  public.email_marketing_provider_events,
  public.email_marketing_lead_rate_limits to service_role;
grant usage, select on sequence public.email_marketing_consent_events_id_seq,
  public.email_marketing_provider_events_id_seq to service_role;

create or replace function public.capture_email_marketing_lead(
  p_email text,
  p_locale text,
  p_source text,
  p_tags text[],
  p_marketing_consent boolean,
  p_consent_policy_version text
)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_email text := lower(btrim(p_email));
  v_lead_id uuid;
  v_registered_user_id uuid;
  v_consent_event_id bigint;
begin
  if v_email is null or length(v_email) > 254 or v_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then
    raise exception 'Invalid email address';
  end if;
  if p_locale is null or p_locale not in ('en', 'fr', 'ar') then
    raise exception 'Invalid locale';
  end if;
  if p_source is null or p_source <> 'homepage_starter_pack' then
    raise exception 'Invalid lead source';
  end if;
  if p_marketing_consent is null then
    raise exception 'Marketing consent must be explicit';
  end if;
  if coalesce(cardinality(p_tags), 0) > 20 then
    raise exception 'Too many lead tags';
  end if;
  if p_consent_policy_version is null or length(p_consent_policy_version) > 80 then
    raise exception 'Invalid consent policy version';
  end if;

  select u.id into v_registered_user_id
  from auth.users u
  where lower(u.email) = v_email
  limit 1;

  insert into public.email_marketing_leads as existing (
    email, locale, source, tags, registered_user_id, registered_at
  ) values (
    v_email, p_locale, p_source, coalesce(p_tags, '{}'),
    v_registered_user_id,
    case when v_registered_user_id is null then null else now() end
  )
  on conflict (email) do update set
    locale = excluded.locale,
    source = excluded.source,
    tags = array(
      select distinct tag
      from unnest(existing.tags || excluded.tags) as all_tags(tag)
      order by tag
    ),
    registered_user_id = coalesce(existing.registered_user_id, excluded.registered_user_id),
    registered_at = coalesce(existing.registered_at, excluded.registered_at),
    updated_at = now()
  returning id into v_lead_id;

  if p_marketing_consent then
    insert into public.email_marketing_subscriptions (
      lead_id, status, consented_at, consent_source, consent_locale,
      consent_policy_version, unsubscribed_at, unsubscribe_token_hash, updated_at
    ) values (
      v_lead_id, 'subscribed', now(), p_source, p_locale,
      p_consent_policy_version, null, null, now()
    )
    on conflict (lead_id) do update set
      status = 'subscribed',
      consented_at = now(),
      consent_source = excluded.consent_source,
      consent_locale = excluded.consent_locale,
      consent_policy_version = excluded.consent_policy_version,
      unsubscribed_at = null,
      unsubscribe_token_hash = null,
      updated_at = now();

    insert into public.email_marketing_consent_events (
      lead_id, action, source, locale, policy_version
    ) values (
      v_lead_id, 'granted', p_source, p_locale, p_consent_policy_version
    ) returning id into v_consent_event_id;

    insert into public.email_marketing_outbox (
      lead_id, message_class, job_kind, idempotency_key
    ) values (
      v_lead_id, 'provider_command', 'sync_marketing_contact',
      'sync-contact:' || v_consent_event_id::text
    );
  end if;

  insert into public.email_marketing_outbox (
    lead_id, message_class, job_kind, template_key, idempotency_key
  ) values (
    v_lead_id, 'transactional', 'starter_pack', 'starter-pack-v1', 'starter-pack-v1'
  )
  on conflict (lead_id, idempotency_key) do nothing;

  return v_lead_id;
end;
$$;

create or replace function public.consume_email_marketing_lead_rate_limit(
  p_bucket_key text,
  p_window_start timestamptz,
  p_limit integer
)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_count integer;
begin
  if p_bucket_key is null or p_bucket_key !~ '^[a-f0-9]{64}$'
    or p_window_start is null or p_limit is null or p_limit < 1 or p_limit > 100 then
    raise exception 'Invalid rate limit parameters';
  end if;

  insert into public.email_marketing_lead_rate_limits as current_bucket (
    bucket_key, window_start, request_count
  ) values (p_bucket_key, p_window_start, 1)
  on conflict (bucket_key, window_start) do update
    set request_count = current_bucket.request_count + 1
  returning request_count into v_count;

  delete from public.email_marketing_lead_rate_limits
  where window_start < now() - interval '2 days';
  return v_count <= p_limit;
end;
$$;

create or replace function public.schedule_email_marketing_nurture(
  p_lead_id uuid,
  p_sequence_key text,
  p_sequence_step integer,
  p_template_key text,
  p_scheduled_for timestamptz
)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_job_id uuid;
begin
  if p_sequence_key is null or p_sequence_key !~ '^[a-zA-Z0-9_-]{1,80}$'
    or p_template_key is null or p_template_key !~ '^[a-zA-Z0-9_-]{1,100}$'
    or p_sequence_step < 0 or p_sequence_step > 100
    or p_scheduled_for is null then
    raise exception 'Invalid nurture schedule';
  end if;
  if not exists (
    select 1
    from public.email_marketing_leads l
    join public.email_marketing_subscriptions s on s.lead_id = l.id
    where l.id = p_lead_id and l.registered_at is null and s.status = 'subscribed'
  ) then
    return null;
  end if;

  insert into public.email_marketing_outbox (
    lead_id, message_class, job_kind, template_key, sequence_key,
    sequence_step, scheduled_for, idempotency_key
  ) values (
    p_lead_id, 'marketing', 'nurture', p_template_key, p_sequence_key,
    p_sequence_step, p_scheduled_for,
    'nurture:' || p_sequence_key || ':' || p_sequence_step::text
  )
  on conflict (lead_id, idempotency_key) do update set
    template_key = excluded.template_key,
    scheduled_for = excluded.scheduled_for,
    status = case
      when email_marketing_outbox.status = 'cancelled' then 'cancelled'
      else email_marketing_outbox.status
    end,
    updated_at = now()
  returning id into v_job_id;
  return v_job_id;
end;
$$;

create or replace function public.unsubscribe_email_marketing(p_token_hash text)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_lead_id uuid;
  v_locale text;
  v_policy_version text;
  v_consented_at timestamptz;
begin
  if p_token_hash is null or p_token_hash !~ '^[a-f0-9]{64}$' then
    return false;
  end if;
  select s.lead_id, s.consent_locale, s.consent_policy_version, s.consented_at
  into v_lead_id, v_locale, v_policy_version, v_consented_at
  from public.email_marketing_subscriptions s
  where s.unsubscribe_token_hash = p_token_hash
    and s.status = 'subscribed'
  for update;
  if v_lead_id is null then return false; end if;

  update public.email_marketing_subscriptions
  set status = 'unsubscribed', unsubscribed_at = now(), updated_at = now()
  where lead_id = v_lead_id;
  insert into public.email_marketing_consent_events (
    lead_id, action, source, locale, policy_version
  ) values (v_lead_id, 'withdrawn', 'email_unsubscribe', v_locale, v_policy_version);
  update public.email_marketing_outbox
  set status = 'cancelled', updated_at = now()
  where lead_id = v_lead_id
    and job_kind in ('nurture', 'sync_marketing_contact')
    and status in ('queued', 'processing');
  insert into public.email_marketing_outbox (
    lead_id, message_class, job_kind, idempotency_key
  ) values (
    v_lead_id, 'provider_command', 'unsubscribe',
    'unsubscribe:' || v_lead_id::text || ':' || extract(epoch from v_consented_at)::text
  )
  on conflict (lead_id, idempotency_key) do nothing;
  return true;
end;
$$;

create or replace function public.unsubscribe_email_marketing_by_email(p_email text)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_lead_id uuid;
  v_locale text;
  v_policy_version text;
  v_consented_at timestamptz;
begin
  select s.lead_id, s.consent_locale, s.consent_policy_version, s.consented_at
  into v_lead_id, v_locale, v_policy_version, v_consented_at
  from public.email_marketing_subscriptions s
  join public.email_marketing_leads l on l.id = s.lead_id
  where l.email = lower(btrim(p_email)) and s.status = 'subscribed'
  for update of s;
  if v_lead_id is null then return false; end if;

  update public.email_marketing_subscriptions
  set status = 'unsubscribed', unsubscribed_at = now(), updated_at = now()
  where lead_id = v_lead_id;
  insert into public.email_marketing_consent_events (
    lead_id, action, source, locale, policy_version
  ) values (v_lead_id, 'withdrawn', 'provider_webhook', v_locale, v_policy_version);
  update public.email_marketing_outbox
  set status = 'cancelled', updated_at = now()
  where lead_id = v_lead_id
    and job_kind in ('nurture', 'sync_marketing_contact')
    and status in ('queued', 'processing');
  insert into public.email_marketing_outbox (
    lead_id, message_class, job_kind, idempotency_key
  ) values (
    v_lead_id, 'provider_command', 'unsubscribe',
    'unsubscribe:' || v_lead_id::text || ':' || extract(epoch from v_consented_at)::text
  )
  on conflict (lead_id, idempotency_key) do nothing;
  return true;
end;
$$;

create or replace function public.stop_email_marketing_nurture_on_registration()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_lead_id uuid;
begin
  if new.email is null then return new; end if;

  update public.email_marketing_leads
  set registered_user_id = new.id, registered_at = now(), updated_at = now()
  where email = lower(btrim(new.email))
    and registered_user_id is null
  returning id into v_lead_id;

  if v_lead_id is not null then
    update public.email_marketing_outbox
    set status = 'cancelled', updated_at = now()
    where lead_id = v_lead_id
      and job_kind = 'nurture'
      and status in ('queued', 'processing');

    if exists (
      select 1 from public.email_marketing_subscriptions
      where lead_id = v_lead_id and status = 'subscribed'
    ) and exists (
      select 1 from public.email_marketing_outbox
      where lead_id = v_lead_id and job_kind = 'nurture'
    ) then
      insert into public.email_marketing_outbox (
        lead_id, message_class, job_kind, idempotency_key
      ) values (
        v_lead_id, 'provider_command', 'exit_nurture',
        'exit-nurture:' || new.id::text
      )
      on conflict (lead_id, idempotency_key) do nothing;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists email_marketing_auth_user_created on auth.users;
create trigger email_marketing_auth_user_created
after insert on auth.users
for each row execute function public.stop_email_marketing_nurture_on_registration();

create or replace function public.claim_due_email_marketing_jobs(p_limit integer default 25)
returns table (
  job_id uuid,
  lead_id uuid,
  recipient_email text,
  locale text,
  tags text[],
  job_kind text,
  template_key text,
  sequence_key text,
  idempotency_key text,
  attempt_count integer
)
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  update public.email_marketing_outbox
  set status = case when attempt_count >= 5 then 'failed' else 'queued' end,
      updated_at = now()
  where status = 'processing' and updated_at < now() - interval '15 minutes';

  update public.email_marketing_outbox j
  set status = 'cancelled', updated_at = now()
  where j.status = 'queued'
    and (
      (j.job_kind = 'nurture' and not exists (
        select 1 from public.email_marketing_subscriptions s
        join public.email_marketing_leads l on l.id = s.lead_id
        where s.lead_id = j.lead_id and s.status = 'subscribed'
          and l.registered_at is null
      ))
      or (j.job_kind = 'sync_marketing_contact' and not exists (
        select 1 from public.email_marketing_subscriptions s
        where s.lead_id = j.lead_id and s.status = 'subscribed'
      ))
    );

  return query
  with candidates as (
    select j.id
    from public.email_marketing_outbox j
    where j.status = 'queued' and j.scheduled_for <= now()
      and (
        j.job_kind not in ('nurture', 'sync_marketing_contact')
        or (
          j.job_kind = 'nurture'
          and exists (
          select 1 from public.email_marketing_subscriptions s
          join public.email_marketing_leads l on l.id = s.lead_id
          where s.lead_id = j.lead_id and s.status = 'subscribed'
            and l.registered_at is null
          )
        )
        or (
          j.job_kind = 'sync_marketing_contact'
          and exists (
            select 1 from public.email_marketing_subscriptions s
            where s.lead_id = j.lead_id and s.status = 'subscribed'
          )
        )
      )
    order by j.scheduled_for, j.created_at
    for update skip locked
    limit greatest(1, least(coalesce(p_limit, 25), 100))
  ), claimed as (
    update public.email_marketing_outbox j
    set status = 'processing', attempt_count = attempt_count + 1, updated_at = now()
    from candidates c
    where j.id = c.id
    returning j.id, j.lead_id, j.job_kind, j.template_key, j.sequence_key, j.idempotency_key, j.attempt_count
  )
  select c.id, c.lead_id, l.email, l.locale, l.tags, c.job_kind,
         c.template_key, c.sequence_key, c.idempotency_key, c.attempt_count
  from claimed c
  join public.email_marketing_leads l on l.id = c.lead_id;
end;
$$;

revoke all on function public.capture_email_marketing_lead(text, text, text, text[], boolean, text) from public, anon, authenticated;
revoke all on function public.consume_email_marketing_lead_rate_limit(text, timestamptz, integer) from public, anon, authenticated;
revoke all on function public.schedule_email_marketing_nurture(uuid, text, integer, text, timestamptz) from public, anon, authenticated;
revoke all on function public.unsubscribe_email_marketing(text) from public, anon, authenticated;
revoke all on function public.unsubscribe_email_marketing_by_email(text) from public, anon, authenticated;
revoke all on function public.stop_email_marketing_nurture_on_registration() from public, anon, authenticated;
revoke all on function public.claim_due_email_marketing_jobs(integer) from public, anon, authenticated;
grant execute on function public.capture_email_marketing_lead(text, text, text, text[], boolean, text) to service_role;
grant execute on function public.consume_email_marketing_lead_rate_limit(text, timestamptz, integer) to service_role;
grant execute on function public.schedule_email_marketing_nurture(uuid, text, integer, text, timestamptz) to service_role;
grant execute on function public.unsubscribe_email_marketing(text) to service_role;
grant execute on function public.unsubscribe_email_marketing_by_email(text) to service_role;
grant execute on function public.claim_due_email_marketing_jobs(integer) to service_role;
