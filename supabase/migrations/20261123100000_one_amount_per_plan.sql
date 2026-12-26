-- One monthly amount per plan: Free gets 40 whatever the account's age, Pro gets 640 in
-- total, and new accounts get no starter credits.

-- Many starter credits are due but not written yet, so the policy stays open for the
-- accounts that exist today. Closing it would take those credits away.
update public.credit_grant_policies
set accounts_created_to = now()
where source = 'starter' and accounts_created_to is null
  and (effective_to is null or effective_to > now());

-- A month already granted isn't granted again: grants are unique per source and month.
delete from public.credit_grant_policies where source = 'monthly' and effective_from >= now();
update public.credit_grant_policies set effective_to = now()
where source = 'monthly' and (effective_to is null or effective_to > now());
insert into public.credit_grant_policies (source, amount, cadence, expiry_kind, effective_from)
values ('monthly', 40, 'monthly', 'month_end', now());

-- Pro is stored as what it adds to Free, so Pro given mid-month adds only the difference.
select public._credit_policy_set_amount('pro', 600);

-- The credits switch leaves the admin panel; each AI feature has its own. If it was off,
-- turn those off instead so AI doesn't come back by itself.
update public.ai_feature_settings set enabled = false
where feature in ('quiz', 'story', 'narration_story')
  and exists (select 1 from public.ai_credit_settings where not enabled);
update public.ai_credit_settings set enabled = true where not enabled;
comment on column public.ai_credit_settings.enabled is
  'Always true. Nothing in the app changes it; use the switches in ai_feature_settings.';

-- Everyone's AI renews on the 1st (UTC), so the app no longer asks for a schedule.
drop function public.my_credit_schedule();

-- A reset gives this month's amount back. Starter credits, opening balances and
-- never-expiring credits from older resets are not monthly, so it leaves them alone.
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
    and l.expires_at > v_now
    and g.source in ('monthly', 'pro', 'self_topup', 'reset');

  insert into public.ai_credit_ledger
    (user_id, kind, amount, source, expires_at, created_by, note)
  select
    p_user_id, 'grant', p.amount, 'reset',
    (date_trunc('month', v_now at time zone 'utc') + interval '1 month') at time zone 'utc',
    auth.uid(), v_note
  from public.credit_grant_policies p
  where p.source in ('monthly', 'pro')
    and (p.source <> 'pro' or public._had_pro_this_month(p_user_id, v_now))
    and p.effective_from <= v_now
    and (p.effective_to is null or p.effective_to > v_now);

  perform public._admin_audit_insert(
    'reset_ai_credits', 'user', p_user_id::text, jsonb_build_object('note', v_note)
  );
end;
$$;

-- Takes each plan's whole monthly amount.
drop function public.admin_set_ai_credit_settings(integer, integer, integer, numeric, numeric, numeric, numeric, integer);
create function public.admin_set_ai_credit_settings(p_free integer, p_pro integer, p_topup integer, p_quiz_per_question numeric, p_story_base numeric, p_story_per_term numeric, p_narration_per_thousand numeric)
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
  if p_free is null or p_free not between 1 and 1000000
     or p_pro is null or p_pro not between 1 and 1000000 then
    raise exception 'Monthly amounts must be between 1 and 1000000';
  end if;
  if p_pro <= p_free then
    raise exception 'Pro must get more than Free';
  end if;
  if p_topup is null or p_topup not between 1 and 10000 then
    raise exception 'The top-up amount must be between 1 and 10000';
  end if;
  if p_quiz_per_question is null or p_quiz_per_question not between 0.001 and 1000
     or p_story_per_term is null or p_story_per_term not between 0.001 and 1000
     or p_narration_per_thousand is null or p_narration_per_thousand not between 0.001 and 1000
     or p_story_base is null or p_story_base not between 0 and 1000 then
    raise exception 'Prices must be between 0.001 and 1000 (the base between 0 and 1000)';
  end if;

  select jsonb_build_object(
    'free', sum(amount) filter (where source = 'monthly'),
    'pro', sum(amount) filter (where source in ('monthly', 'pro')),
    'topup', sum(amount) filter (where source = 'self_topup'),
    'prices', (select jsonb_object_agg(f, jsonb_build_array(base_credits, credits_per_unit))
               from (
                 select distinct on (feature) feature as f, base_credits, credits_per_unit
                 from public.credit_prices
                 where effective_from <= clock_timestamp()
                 order by feature, effective_from desc
               ) x)
  ) into v_old
  from public.credit_grant_policies
  where effective_to is null;

  perform public._credit_policy_set_amount('monthly', p_free);
  perform public._credit_policy_set_amount('pro', p_pro - p_free);
  perform public._credit_policy_set_amount('self_topup', p_topup);
  perform public._credit_price_set('quiz', 0, p_quiz_per_question);
  perform public._credit_price_set('story', p_story_base, p_story_per_term);
  perform public._credit_price_set('narration_story', 0, p_narration_per_thousand);

  perform public._admin_audit_insert(
    'set_ai_credit_settings', 'settings', 'ai_credits',
    jsonb_build_object(
      'old', v_old,
      'new', jsonb_build_object(
        'free', p_free, 'pro', p_pro, 'topup', p_topup,
        'quiz', p_quiz_per_question,
        'story', jsonb_build_array(p_story_base, p_story_per_term),
        'narration', p_narration_per_thousand
      )
    )
  );
end;
$$;

revoke all on function public.admin_set_ai_credit_settings(
  integer, integer, integer, numeric, numeric, numeric, numeric
) from public, anon;
grant execute on function public.admin_set_ai_credit_settings(
  integer, integer, integer, numeric, numeric, numeric, numeric
) to authenticated;
