-- Be ready by a date, for members with Pro. A collection's goals can carry the date
-- it should be mastered by; the app works out the daily goals and updates them once a
-- day. See docs/goals.md.
--
-- Rollback (as a new migration): restore my_get_goal_day and my_save_collection_goals
-- from 20261114100000, then drop my_set_goal_date and the two columns.

alter table public.collection_goals
  add column target_date date,
  add column planned_on date;

comment on column public.collection_goals.target_date is
  'The day the member wants the collection mastered by. Only counts while they have Pro and the day is ahead.';
comment on column public.collection_goals.planned_on is
  'The member''s local day the goals were last worked out for target_date.';

-- Sets, updates or (with no date) removes a collection's date. Without goals the current
-- ones stay. p_expected_date marks the daily update: it does nothing when the date has
-- changed since or today is already planned, so two tabs can't both apply one.
create function public.my_set_goal_date(
  p_collection_id uuid,
  p_date date,
  p_goals jsonb default null,
  p_expected_date date default null
)
returns boolean
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_today date;
  v_row public.collection_goals%rowtype;
begin
  if v_user is null then
    raise exception 'Not authenticated';
  end if;
  if not public.is_in_user_collections(p_collection_id) then
    raise exception 'Collection is not in your library';
  end if;

  if p_date is null then
    update public.collection_goals
    set target_date = null, planned_on = null, updated_at = now()
    where user_id = v_user and collection_id = p_collection_id;
    return found;
  end if;

  if not public._is_pro(v_user, now()) then
    raise exception 'A date is part of Pro';
  end if;

  select c.today into v_today from public.goal_day_counts(v_user, p_collection_id) c;
  if p_date <= v_today or p_date > v_today + 365 then
    raise exception 'The date must be within the next year';
  end if;

  select * into v_row
  from public.collection_goals
  where user_id = v_user and collection_id = p_collection_id
  for update;
  if p_expected_date is not null
    and (v_row.target_date is distinct from p_expected_date or v_row.planned_on = v_today) then
    return false;
  end if;

  if p_goals is not null then
    perform public.set_collection_goal_tiers(
      v_user, p_collection_id, p_goals, array['read', 'review', 'quiz']
    );
  end if;
  update public.collection_goals
  set target_date = p_date, planned_on = v_today, updated_at = now()
  where user_id = v_user and collection_id = p_collection_id;
  return found;
end;
$$;

revoke all on function public.my_set_goal_date(uuid, date, jsonb, date) from public, anon;
grant execute on function public.my_set_goal_date(uuid, date, jsonb, date) to authenticated;

-- Adds the date and whether today's goals still have to be worked out for it. Both are
-- empty without Pro or once the day has come, so callers need no check of their own.
drop function public.my_get_goal_day(uuid);
create function public.my_get_goal_day(p_collection_id uuid default null)
returns table (
  today date,
  read_count integer,
  reviewed_count integer,
  quizzed_count integer,
  read_goal integer,
  review_goal integer,
  quiz_goal integer,
  celebrated text[],
  target_date date,
  pace_due boolean
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;

  return query
  select
    c.today,
    c.read_count,
    c.reviewed_count,
    c.quizzed_count,
    g.read_goal,
    g.review_goal,
    g.quiz_goal,
    case when g.celebrated_on = c.today then g.celebrated_tiers else '{}'::text[] end,
    d.active_date,
    d.active_date is not null and g.planned_on is distinct from c.today
  from public.goal_day_counts(auth.uid(), p_collection_id) c
  left join public.collection_goals g
    on g.user_id = auth.uid() and g.collection_id = p_collection_id
  cross join lateral (
    select case
      when g.target_date > c.today and public._is_pro(auth.uid(), now()) then g.target_date
    end as active_date
  ) d;
end;
$$;

revoke all on function public.my_get_goal_day(uuid) from public, anon;
grant execute on function public.my_get_goal_day(uuid) to authenticated;

-- Goals set by hand replace a date. Copying to every collection leaves the ones that are
-- working towards a date alone.
create or replace function public.my_save_collection_goals(
  p_collection_id uuid,
  p_goals jsonb,
  p_apply_all boolean,
  p_tiers text[]
)
returns void
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_all constant text[] := array['read', 'review', 'quiz'];
  v_tiers text[];
  v_id uuid;
  v_ids uuid[] := array[p_collection_id];
  v_default jsonb;
begin
  if v_user is null then
    raise exception 'Not authenticated';
  end if;
  if not public.is_in_user_collections(p_collection_id) then
    raise exception 'Collection is not in your library';
  end if;

  perform public.set_collection_goal_tiers(v_user, p_collection_id, p_goals, v_all);

  if p_apply_all then
    v_tiers := case when coalesce(cardinality(p_tiers), 0) = 0 then v_all else p_tiers end;
    if exists (select 1 from unnest(v_tiers) t where t <> all (v_all)) then
      raise exception 'Unknown goal tier';
    end if;

    for v_id in
      select c.id from public.collections c where c.owner_id = v_user
      union
      select uc.collection_id from public.user_collections uc where uc.user_id = v_user
    loop
      if v_id <> p_collection_id
        and (select d.target_date is null from public.my_get_goal_day(v_id) d) then
        perform public.set_collection_goal_tiers(v_user, v_id, p_goals, v_tiers);
        v_ids := v_ids || v_id;
      end if;
    end loop;
  end if;

  update public.collection_goals
  set target_date = null, planned_on = null
  where user_id = v_user and collection_id = any (v_ids) and target_date is not null;

  if not p_apply_all then
    return;
  end if;

  select coalesce(new_collection_goals, '{}'::jsonb) into v_default
  from public.user_settings where user_id = v_user;
  v_default := jsonb_build_object(
    'read', case when 'read' = any (v_tiers)
      then coalesce(to_jsonb(public.goal_value(p_goals -> 'read')), 'null'::jsonb)
      else coalesce(v_default -> 'read', 'null'::jsonb) end,
    'review', case when 'review' = any (v_tiers)
      then coalesce(to_jsonb(public.goal_value(p_goals -> 'review')), 'null'::jsonb)
      else coalesce(v_default -> 'review', 'null'::jsonb) end,
    'quiz', case when 'quiz' = any (v_tiers)
      then coalesce(to_jsonb(public.goal_value(p_goals -> 'quiz')), 'null'::jsonb)
      else coalesce(v_default -> 'quiz', 'null'::jsonb) end
  );
  if v_default -> 'read' = 'null'::jsonb
    and v_default -> 'review' = 'null'::jsonb
    and v_default -> 'quiz' = 'null'::jsonb then
    v_default := null;
  end if;

  insert into public.user_settings (user_id, new_collection_goals)
  values (v_user, v_default)
  on conflict (user_id) do update
  set new_collection_goals = excluded.new_collection_goals, updated_at = now();
end;
$$;
