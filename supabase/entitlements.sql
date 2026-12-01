create table if not exists public.user_feature_entitlements (
  user_id uuid not null references auth.users(id) on delete cascade,
  feature_key text not null check (
    feature_key in ('hsk_4_5', 'advanced_conversations', 'premium_learning_tools')
  ),
  granted_at timestamptz not null default now(),
  expires_at timestamptz,
  primary key (user_id, feature_key)
);

alter table public.user_feature_entitlements enable row level security;
revoke all on public.user_feature_entitlements from public, anon, authenticated;
grant select, insert, update, delete on public.user_feature_entitlements to service_role;

create or replace function public.has_feature_access(p_feature_key text)
returns boolean
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $$
declare
  v_user_id uuid := auth.uid();
begin
  if p_feature_key is null or p_feature_key not in (
    'hsk_1_3',
    'core_vocabulary',
    'essential_exercises',
    'progress_tracking',
    'hsk_4_5',
    'advanced_conversations',
    'premium_learning_tools'
  ) then
    raise exception 'Unknown feature';
  end if;

  if p_feature_key in (
    'hsk_1_3',
    'core_vocabulary',
    'essential_exercises',
    'progress_tracking'
  ) then
    return true;
  end if;

  if v_user_id is null then
    return false;
  end if;

  return exists (
    select 1
    from public.user_feature_entitlements e
    where e.user_id = v_user_id
      and e.feature_key = p_feature_key
      and (e.expires_at is null or e.expires_at > statement_timestamp())
  );
end;
$$;

revoke all on function public.has_feature_access(text) from public;
grant execute on function public.has_feature_access(text) to anon, authenticated;
