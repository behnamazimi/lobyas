-- Behavior checks for Pro access and the credits it adds. Runs in one
-- transaction and rolls back, so it is safe against the local database:
--   psql "$DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/pro_access.sql
begin;

create function pg_temp.make_user(p_email text, p_admin boolean default false)
returns uuid
language plpgsql
as $$
declare
  v_id uuid := gen_random_uuid();
  v_code text := 'T' || replace(gen_random_uuid()::text, '-', '');
begin
  insert into public.referral_codes (code) values (v_code);
  insert into auth.users (id, email, raw_user_meta_data, aud, role)
  values (v_id, p_email, jsonb_build_object('referral_code', v_code), 'authenticated', 'authenticated');
  if p_admin then
    update public.users set role = 'admin' where id = v_id;
  end if;
  return v_id;
end;
$$;

create function pg_temp.act_as(p_user uuid) returns void
language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
end;
$$;

create function pg_temp.remaining(p_user uuid) returns integer
language sql as $$ select remaining from public.ai_credit_balance(p_user) $$;

create function pg_temp.next_month(p_user uuid) returns bigint
language sql as $$
  select sum(amount) from public._ai_credit_due_grants(p_user, now() + interval '1 month')
$$;

-- Everyone gets the same Free amount, and older accounts keep unused starter credits.
do $$
declare
  v_new uuid := pg_temp.make_user('free1@example.test');
  v_existing uuid := pg_temp.make_user('free2@example.test');
begin
  update public.users
  set created_at = (select accounts_created_to - interval '1 second'
                    from public.credit_grant_policies where source = 'starter')
  where id = v_existing;
  assert pg_temp.remaining(v_new) = 40, 'a new account gets 40, got ' || pg_temp.remaining(v_new);
  assert pg_temp.remaining(v_existing) = 90, 'starter credits stay, got ' || pg_temp.remaining(v_existing);
  assert pg_temp.next_month(v_new) = 40 and pg_temp.next_month(v_existing) - 50 = 40,
    'both get 40 next month';
end;
$$;

-- Giving and ending Pro, and the credits that follow it.
do $$
declare
  v_admin uuid := pg_temp.make_user('pro-admin@example.test', true);
  u uuid := pg_temp.make_user('pro1@example.test');
  r record;
begin
  assert not public._is_pro(u, now()), 'nobody starts with Pro';

  -- Use this month's free credits first, so a mid-month gift has to add its own.
  perform public.reserve_ai_credits(u, 'quiz', 20);
  assert pg_temp.remaining(u) = 20, 'free credits are partly used';

  perform pg_temp.act_as(v_admin);
  perform public.admin_give_pro(u, ' early member ');
  execute 'reset role';
  assert public._is_pro(u, now()), 'a gift gives Pro';
  assert pg_temp.remaining(u) = 620, 'a mid-month gift adds 600 at once';

  perform public.reserve_ai_credits(u, 'quiz', 10);
  perform public.reserve_ai_credits(u, 'quiz', 10);
  assert (select count(*) from public.ai_credit_ledger where user_id = u and source = 'pro') = 1,
    'Pro credits are granted once a month';

  perform pg_temp.act_as(v_admin);
  begin
    perform public.admin_give_pro(u, null);
    assert false, 'a second gift should be refused';
  exception when sqlstate 'AD001' then
    assert sqlerrm = 'They already have Pro.', 'got ' || sqlerrm;
  end;
  execute 'reset role';

  perform pg_temp.act_as(u);
  select * into r from public.my_plan();
  assert r.is_pro and r.ends_at is null, 'the plan says Pro with no end';
  execute 'reset role';
  assert pg_temp.next_month(u) = 640, 'next month includes Pro, got ' || pg_temp.next_month(u);

  -- Ending keeps this month's credits, and next month brings only the free ones.
  perform pg_temp.act_as(v_admin);
  perform public.admin_end_pro(u);
  execute 'reset role';
  assert not public._is_pro(u, now()), 'ended';
  assert pg_temp.remaining(u) = 600, 'credits already given stay until they lapse';
  perform pg_temp.act_as(u);
  assert not (select is_pro from public.my_plan()), 'the plan says Free';
  execute 'reset role';
  assert pg_temp.next_month(u) = 40, 'only the Free amount comes next';

  -- Giving Pro again in the same month doesn't grant the credits twice.
  perform pg_temp.act_as(v_admin);
  perform public.admin_give_pro(u, null, now() + interval '1 year');
  execute 'reset role';
  assert pg_temp.remaining(u) = 600, 'no second allowance in one month';

  assert (select array_agg(action order by id) from public.admin_audit_log where target_id = u::text)
         = array['give_pro', 'end_pro', 'give_pro'], 'every change is audited';
end;
$$;

-- Dates: a gift that ended, one that ends before the refill, and overlapping rows.
do $$
declare
  u uuid := pg_temp.make_user('pro2@example.test');
  v_month_start timestamptz := date_trunc('month', now() at time zone 'utc') at time zone 'utc';
  v_month_end timestamptz := (date_trunc('month', now() at time zone 'utc') + interval '1 month') at time zone 'utc';
  r record;
begin
  insert into public.pro_access (user_id, source, starts_at, ends_at)
  values (u, 'gift', v_month_start - interval '2 days', v_month_start);
  assert pg_temp.remaining(u) = 40, 'a gift that ended last month adds nothing';

  insert into public.pro_access (user_id, source, starts_at, ends_at)
  values (u, 'gift', now() - interval '1 hour', v_month_end);
  perform pg_temp.act_as(u);
  select * into r from public.my_plan();
  assert r.is_pro and r.ends_at = v_month_end, 'the plan shows the end date';
  execute 'reset role';
  assert pg_temp.next_month(u) = 40, 'Pro that ends with the month is not part of the next one';

  insert into public.pro_access (user_id, source, starts_at, ends_at)
  values (u, 'gift', now() - interval '1 hour', v_month_end + interval '40 days');
  assert pg_temp.remaining(u) = 640, 'two current rows give one allowance';
  perform pg_temp.act_as(u);
  assert (select ends_at from public.my_plan()) = v_month_end + interval '40 days', 'the later end wins';
  execute 'reset role';
end;
$$;

-- Pro that ends before any AI was used still leaves the month's credits.
do $$
declare
  v_admin uuid := pg_temp.make_user('pro-admin4@example.test', true);
  u uuid := pg_temp.make_user('pro6@example.test');
begin
  perform pg_temp.act_as(v_admin);
  perform public.admin_give_pro(u, null);
  perform public.admin_end_pro(u);
  execute 'reset role';
  assert pg_temp.remaining(u) = 640, 'ending Pro keeps unused credits, got ' || pg_temp.remaining(u);

  -- A reset afterwards keeps them too, and Pro given again doesn't double them.
  perform pg_temp.act_as(v_admin);
  perform public.admin_reset_ai_credits(u, null);
  perform public.admin_give_pro(u, null);
  execute 'reset role';
  assert pg_temp.remaining(u) = 640, 'one allowance after a reset, got ' || pg_temp.remaining(u);
end;
$$;

-- A reset gives a Pro member the full amount back, however often it is done.
do $$
declare
  v_admin uuid := pg_temp.make_user('pro-admin2@example.test', true);
  u uuid := pg_temp.make_user('pro3@example.test');
begin
  perform pg_temp.act_as(v_admin);
  perform public.admin_give_pro(u, null);
  execute 'reset role';
  perform public.reserve_ai_credits(u, 'quiz', 100);
  perform pg_temp.act_as(v_admin);
  perform public.admin_reset_ai_credits(u, null);
  perform public.admin_reset_ai_credits(u, null);
  execute 'reset role';
  assert pg_temp.remaining(u) = 640, 'two resets give one allowance, got ' || pg_temp.remaining(u);
end;
$$;

-- Changing Free alone keeps Pro's total, and Pro can't be the smaller plan.
do $$
declare
  v_admin uuid := pg_temp.make_user('pro-admin3@example.test', true);
  u uuid := pg_temp.make_user('pro4@example.test');
  v_free uuid := pg_temp.make_user('free4@example.test');
begin
  insert into public.pro_access (user_id, source) values (u, 'gift');
  perform pg_temp.act_as(v_admin);
  perform public.admin_set_ai_credit_settings(50, 640, 30, 1, 2, 0.5, 7.5);
  begin
    perform public.admin_set_ai_credit_settings(50, 50, 30, 1, 2, 0.5, 7.5);
    assert false, 'Pro got no more than Free';
  exception when raise_exception then
    assert sqlerrm like 'Pro must get more%', 'got ' || sqlerrm;
  end;
  execute 'reset role';
  assert pg_temp.remaining(u) = 640, 'Pro gets its total, got ' || pg_temp.remaining(u);
  assert pg_temp.remaining(v_free) = 50, 'Free gets its own, got ' || pg_temp.remaining(v_free);
end;
$$;

-- Members can't give themselves Pro, or read the notes.
do $$
declare
  u uuid := pg_temp.make_user('pro5@example.test');
begin
  insert into public.pro_access (user_id, source, note) values (u, 'gift', 'private');
  perform pg_temp.act_as(u);
  assert (select count(*) from public.pro_access) = 0, 'members read no rows';
  begin
    perform public.admin_give_pro(u, null);
    assert false, 'a member gave Pro';
  exception when raise_exception then
    assert sqlerrm like 'Only admins%', 'got ' || sqlerrm;
  end;
  begin
    perform public.admin_end_pro(u);
    assert false, 'a member ended Pro';
  exception when raise_exception then
    assert sqlerrm like 'Only admins%', 'got ' || sqlerrm;
  end;
  begin
    insert into public.pro_access (user_id, source) values (u, 'gift');
    assert false, 'a member inserted a row';
  exception when insufficient_privilege then null;
  end;
  execute 'reset role';

  assert not has_function_privilege('authenticated', 'public._is_pro(uuid,timestamptz)', 'execute'),
    'members cannot look up other people';
  assert not has_function_privilege('anon', 'public.my_plan()', 'execute'), 'anon has no plan';
end;
$$;

rollback;
