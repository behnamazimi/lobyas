-- Who has Pro. Having Pro is separate from paying for it: a row says from when until
-- when, and a payment provider will later write rows the same way an admin's gift does.
-- Pro adds a monthly amount of AI credits on top of the free one.
--
-- Rollback (as a new migration): close the 'pro' grant policy, restore the four
-- functions below from 20261018110000 and 20261021100000, then drop the new functions
-- and public.pro_access.

create table public.pro_access (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.users (id) on delete cascade,
  source text not null check (source in ('gift')),
  starts_at timestamptz not null default now(),
  ends_at timestamptz check (ends_at >= starts_at),
  note text check (char_length(note) <= 200),
  created_by uuid references public.users (id) on delete set null,
  created_at timestamptz not null default now()
);

comment on table public.pro_access is 'Who has Pro, from when until when and why. A person has Pro while any row is current; ended rows are kept as history.';
comment on column public.pro_access.ends_at is 'When this stops giving Pro. Empty means never.';
comment on column public.pro_access.note is 'For the admins only. Members read their plan through my_plan(), which leaves it out.';

create index pro_access_user_id_idx on public.pro_access (user_id);
create index pro_access_created_by_idx on public.pro_access (created_by);

alter table public.pro_access enable row level security;
create policy "Admins read pro access"
  on public.pro_access for select to authenticated using (public.is_admin());

revoke all on table public.pro_access from public, anon, authenticated, service_role;
grant select on public.pro_access to authenticated;

create function public._is_pro(p_user_id uuid, p_at timestamptz)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.pro_access a
    where a.user_id = p_user_id
      and a.starts_at <= p_at
      and (a.ends_at is null or a.ends_at > p_at)
  )
$$;

revoke all on function public._is_pro(uuid, timestamptz) from public, anon, authenticated;

-- The signed-in person's plan. ends_at is empty on Free, and on Pro with no end.
create function public.my_plan()
returns table (is_pro boolean, ends_at timestamptz)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
begin
  if v_user is null then
    raise exception 'Not authenticated';
  end if;

  return query
  select
    count(*) > 0,
    case when bool_or(a.ends_at is null) then null else max(a.ends_at) end
  from public.pro_access a
  where a.user_id = v_user
    and a.starts_at <= now()
    and (a.ends_at is null or a.ends_at > now());
end;
$$;

revoke all on function public.my_plan() from public, anon;
grant execute on function public.my_plan() to authenticated;

create function public.admin_give_pro(
  p_user_id uuid,
  p_note text,
  p_ends_at timestamptz default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_note text := nullif(trim(p_note), '');
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception 'Only admins can give Pro';
  end if;
  if p_ends_at is not null and p_ends_at <= now() then
    raise exception 'Pick an end date in the future.' using errcode = 'AD001';
  end if;

  -- One at a time per person, so a double click can't give two gifts.
  perform 1 from public.users where id = p_user_id for update;
  if not found then
    raise exception 'That account no longer exists.' using errcode = 'AD001';
  end if;
  -- Not now(): that is when the transaction began, before it waited for the lock.
  if public._is_pro(p_user_id, clock_timestamp()) then
    raise exception 'They already have Pro.' using errcode = 'AD001';
  end if;

  insert into public.pro_access (user_id, source, ends_at, note, created_by)
  values (p_user_id, 'gift', p_ends_at, v_note, auth.uid());

  perform public._admin_audit_insert(
    'give_pro', 'user', p_user_id::text,
    jsonb_build_object('ends_at', p_ends_at, 'note', v_note)
  );
end;
$$;

revoke all on function public.admin_give_pro(uuid, text, timestamptz) from public, anon;
grant execute on function public.admin_give_pro(uuid, text, timestamptz) to authenticated;

-- Ends gifts only: paid access belongs to the payment provider.
create function public.admin_end_pro(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception 'Only admins can end Pro';
  end if;

  update public.pro_access
  set ends_at = now()
  where user_id = p_user_id
    and source = 'gift'
    and (ends_at is null or ends_at > now());
  if not found then
    raise exception 'They don''t have Pro you gave them.' using errcode = 'AD001';
  end if;

  perform public._admin_audit_insert('end_pro', 'user', p_user_id::text, '{}'::jsonb);
end;
$$;

revoke all on function public.admin_end_pro(uuid) from public, anon;
grant execute on function public.admin_end_pro(uuid) to authenticated;

-- 'pro' is its own source because a grant happens once per person, source and month:
-- sharing 'monthly' would give nothing to someone who gets Pro halfway through one.
alter table public.ai_credit_ledger
  drop constraint ai_credit_ledger_source_check,
  add constraint ai_credit_ledger_source_check check (
    source in ('starter', 'monthly', 'pro', 'self_topup', 'admin', 'opening', 'reset', 'refund')
  );
comment on column public.ai_credit_ledger.source is 'Where a lot came from: starter, monthly, pro, self_topup, admin, opening, reset or refund. Required for every grant and refund.';

alter table public.credit_grant_policies
  drop constraint credit_grant_policies_source_check,
  add constraint credit_grant_policies_source_check
    check (source in ('starter', 'monthly', 'pro', 'self_topup'));

insert into public.credit_grant_policies (source, amount, cadence, expiry_kind)
values ('pro', 600, 'monthly', 'month_end');
comment on table public.credit_grant_policies is 'Rules for automatic credit grants (starter, monthly, pro, self top-up): amount, cadence, expiry and which accounts they apply to. Closed by effective_to, never edited.';

-- Whether someone had Pro at any point in p_at's UTC month, up to p_at. Credits
-- are only written on first use, so the month's amount has to outlast Pro itself.
create function public._had_pro_this_month(p_user_id uuid, p_at timestamptz)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.pro_access a
    where a.user_id = p_user_id
      and a.starts_at <= p_at
      and (
        a.ends_at is null
        or a.ends_at > date_trunc('month', p_at at time zone 'utc') at time zone 'utc'
      )
  )
$$;

revoke all on function public._had_pro_this_month(uuid, timestamptz) from public, anon, authenticated;

-- The 'pro' grant is only for people who had Pro this month.
create or replace function public._ai_credit_due_grants(p_user_id uuid, p_at timestamptz)
returns table(policy_id bigint, source text, amount integer, period_key text, expires_at timestamptz)
language sql
stable
security definer
set search_path = public
as $$
  select distinct on (p.source, pk.k)
    p.id,
    p.source,
    p.amount,
    pk.k,
    case p.expiry_kind
      when 'never' then null::timestamptz
      when 'days' then p_at + make_interval(days => p.expiry_days)
      else (date_trunc('month', p_at at time zone 'utc') + interval '1 month') at time zone 'utc'
    end
  from public.credit_grant_policies p
  join public.users u on u.id = p_user_id
  cross join lateral (
    select case p.cadence
      when 'once' then 'once'
      when 'monthly' then to_char(p_at at time zone 'utc', 'YYYY-MM')
      else to_char(p_at at time zone 'utc', 'YYYY-MM-DD')
    end as k
  ) pk
  where not p.on_request
    and (p.source <> 'pro' or public._had_pro_this_month(p_user_id, p_at))
    and p.effective_from <= p_at
    and (p.effective_to is null or p.effective_to > p_at)
    and (p.accounts_created_from is null or u.created_at >= p.accounts_created_from)
    and (p.accounts_created_to is null or u.created_at < p.accounts_created_to)
    and not exists (
      select 1
      from public.ai_credit_ledger g
      where g.user_id = p_user_id
        and g.policy_id is not null
        and g.source = p.source
        and g.period_key = pk.k
    )
  order by p.source, pk.k, p.id desc
$$;

-- The next refill counts Pro's amount too.
create or replace function public.my_credit_schedule()
returns table(next_refill_at timestamptz, next_refill_amount integer, expiring_at timestamptz, expiring_amount integer)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_now timestamptz := clock_timestamp();
  v_next_month timestamptz;
  v_refill_amount integer;
  v_expiring_at timestamptz;
  v_expiring_amount integer;
begin
  if v_user is null then
    raise exception 'Not authenticated';
  end if;

  if not coalesce((select s.enabled from public.ai_credit_settings s where s.id), false) then
    return query select null::timestamptz, null::integer, null::timestamptz, null::integer;
    return;
  end if;

  v_next_month := (date_trunc('month', v_now at time zone 'utc') + interval '1 month') at time zone 'utc';

  select sum(d.amount)::integer into v_refill_amount
  from public._ai_credit_due_grants(v_user, v_next_month) d
  where d.source in ('monthly', 'pro');

  -- Written lots plus this period's grants that are due but not yet written
  -- (the balance counts those too), grouped by when they lapse.
  select x.expires_at, sum(x.credits)::integer
  into v_expiring_at, v_expiring_amount
  from (
    select l.expires_at, l.remaining as credits
    from public._ai_credit_lots(v_user) l
    where l.remaining > 0
    union all
    select d.expires_at, d.amount as credits
    from public._ai_credit_due_grants(v_user, v_now) d
  ) x
  where x.expires_at is not null and x.expires_at > v_now
  group by x.expires_at
  order by x.expires_at
  limit 1;

  return query select
    case when v_refill_amount is null then null::timestamptz else v_next_month end,
    v_refill_amount,
    v_expiring_at,
    v_expiring_amount;
end;
$$;

-- Gives a Pro member's amount back too, and writes off what earlier resets gave:
-- leaving those meant that resetting someone twice stacked two allowances.
create or replace function public.admin_reset_ai_credits(p_user_id uuid, p_note text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_now timestamptz;
  v_note text := nullif(trim(p_note), '');
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception 'Only admins can reset AI credits';
  end if;

  v_now := public._ai_credit_settle(p_user_id);

  insert into public.ai_credit_ledger (user_id, kind, amount, lot_id, reason, created_by, note)
  select p_user_id, 'expire', l.remaining, l.lot_id, 'reset', auth.uid(), v_note
  from public._ai_credit_lots(p_user_id) l
  join public.ai_credit_ledger g on g.id = l.lot_id
  where l.remaining > 0
    and (l.expires_at is null or l.expires_at > v_now)
    and g.source in ('starter', 'monthly', 'pro', 'self_topup', 'opening', 'reset');

  insert into public.ai_credit_ledger
    (user_id, kind, amount, source, expires_at, created_by, note)
  select
    p_user_id, 'grant', p.amount, 'reset',
    case p.expiry_kind
      when 'never' then null::timestamptz
      when 'days' then v_now + make_interval(days => p.expiry_days)
      else (date_trunc('month', v_now at time zone 'utc') + interval '1 month') at time zone 'utc'
    end,
    auth.uid(), v_note
  from public.credit_grant_policies p
  join public.users u on u.id = p_user_id
  where not p.on_request
    and p.source in ('starter', 'monthly', 'pro')
    and (p.source <> 'pro' or public._had_pro_this_month(p_user_id, v_now))
    and p.effective_from <= v_now
    and (p.effective_to is null or p.effective_to > v_now)
    and (p.accounts_created_from is null or u.created_at >= p.accounts_created_from)
    and (p.accounts_created_to is null or u.created_at < p.accounts_created_to);

  perform public._admin_audit_insert(
    'reset_ai_credits', 'user', p_user_id::text, jsonb_build_object('note', v_note)
  );
end;
$$;

-- Adds p_pro. It is optional, so the app version running during the deploy keeps working.
drop function public.admin_set_ai_credit_settings(integer, integer, integer, numeric, numeric, numeric, numeric);
create function public.admin_set_ai_credit_settings(p_starter integer, p_monthly integer, p_topup integer, p_quiz_per_question numeric, p_story_base numeric, p_story_per_term numeric, p_narration_per_thousand numeric, p_pro integer default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_old jsonb;
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception 'Only admins can change AI credit settings';
  end if;
  if p_starter is null or p_starter not between 0 and 1000000
     or p_monthly is null or p_monthly not between 0 and 1000000 then
    raise exception 'Allowances must be between 0 and 1000000';
  end if;
  if p_topup is null or p_topup not between 1 and 10000 then
    raise exception 'The top-up amount must be between 1 and 10000';
  end if;
  if p_pro is not null and p_pro not between 1 and 1000000 then
    raise exception 'The Pro amount must be between 1 and 1000000';
  end if;
  if p_quiz_per_question is null or p_quiz_per_question not between 0.001 and 1000
     or p_story_per_term is null or p_story_per_term not between 0.001 and 1000
     or p_narration_per_thousand is null or p_narration_per_thousand not between 0.001 and 1000
     or p_story_base is null or p_story_base not between 0 and 1000 then
    raise exception 'Prices must be between 0.001 and 1000 (the base between 0 and 1000)';
  end if;

  select jsonb_build_object(
    'starter', (select max(amount) from public.credit_grant_policies
                where source = 'starter' and effective_to is null),
    'monthly', (select max(amount) from public.credit_grant_policies
                where source = 'monthly' and effective_to is null),
    'pro', (select max(amount) from public.credit_grant_policies
            where source = 'pro' and effective_to is null),
    'topup', (select max(amount) from public.credit_grant_policies
              where source = 'self_topup' and effective_to is null),
    'prices', (select jsonb_object_agg(f, jsonb_build_array(base_credits, credits_per_unit))
               from (
                 select distinct on (feature) feature as f, base_credits, credits_per_unit
                 from public.credit_prices
                 where effective_from <= clock_timestamp()
                 order by feature, effective_from desc
               ) x)
  ) into v_old;

  perform public._credit_policy_set_amount('starter', p_starter);
  perform public._credit_policy_set_amount('monthly', p_monthly);
  if p_pro is not null then
    perform public._credit_policy_set_amount('pro', p_pro);
  end if;
  perform public._credit_policy_set_amount('self_topup', p_topup);
  perform public._credit_price_set('quiz', 0, p_quiz_per_question);
  perform public._credit_price_set('story', p_story_base, p_story_per_term);
  perform public._credit_price_set('narration_story', 0, p_narration_per_thousand);

  perform public._admin_audit_insert(
    'set_ai_credit_settings', 'settings', 'ai_credits',
    jsonb_build_object(
      'old', v_old,
      'new', jsonb_build_object(
        'starter', p_starter, 'monthly', p_monthly, 'pro', p_pro, 'topup', p_topup,
        'quiz', p_quiz_per_question,
        'story', jsonb_build_array(p_story_base, p_story_per_term),
        'narration', p_narration_per_thousand
      )
    )
  );
end;
$$;

revoke all on function public.admin_set_ai_credit_settings(
  integer, integer, integer, numeric, numeric, numeric, numeric, integer
) from public, anon;
grant execute on function public.admin_set_ai_credit_settings(
  integer, integer, integer, numeric, numeric, numeric, numeric, integer
) to authenticated;
