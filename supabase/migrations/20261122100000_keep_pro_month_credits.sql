-- Ending Pro took back a month's credits that hadn't been used yet, although they are
-- meant to last until the end of the month.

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

-- The 'pro' grant is for people who had Pro this month, not only those who have it now.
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

-- Same rule, so a reset after Pro ends doesn't drop the month's Pro credits.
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

-- Checks for current Pro after waiting for the lock, so two calls at once can't give two gifts.
create or replace function public.admin_give_pro(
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

comment on table public.credit_grant_policies is 'Rules for automatic credit grants (starter, monthly, pro, self top-up): amount, cadence, expiry and which accounts they apply to. Closed by effective_to, never edited.';
