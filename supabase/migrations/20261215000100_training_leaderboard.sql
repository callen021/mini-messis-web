-- Team Training Leaderboard (D144), soccer only.
--
--   1. One run is one record. `record_drill_attempt` takes the id the app gave the run
--      (`p_request_id`): a double tap or a retried request answers with the attempt already
--      saved. Doing the same drill again is a new run with a new id, and counts.
--
--   2. Points. Every recorded drill attempt is one point, whatever the drill and the level, with
--      no daily limit. A Done from before attempts existed (D128 to D138) has no attempt row: it
--      counts as one point, so early practice is not lost. A deleted attempt is gone and counts
--      for nothing. Nothing is summed and stored: the points are read from the rows.
--
--   3. The leaderboard, for a week (Monday to Sunday) or a calendar month in the team's timezone:
--      every player on the roster with their points in the period and their current streak. The
--      streak is the one `training_streak` shows, counted the same way.
--
-- Who: the team's coaches and assistant coaches, and a parent who is an active member with a
-- confirmed link to a child on the roster. It gives a name, a count and a streak; the training
-- tables stay closed to other parents.

-- ---------- 1. one run, one record ----------
alter table public.home_drill_attempts add column request_id uuid;
comment on column public.home_drill_attempts.request_id is
  'The id the app gave this run (D144): the same run submitted twice is saved once.';
create unique index home_drill_attempts_request_idx
  on public.home_drill_attempts (player_id, request_id) where request_id is not null;

-- The D140 function with the request id: the same body, and one check before anything is written.
drop function public.record_drill_attempt(uuid, uuid, int, int, numeric, public.drill_mode);
create function public.record_drill_attempt(
  p_player_id uuid,
  p_item_id uuid,
  p_level int,
  p_reps int default null,
  p_seconds numeric default null,
  p_mode public.drill_mode default 'parent',
  p_request_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_team uuid := public.team_of_player(p_player_id);
  v_content jsonb;
  v_challenge jsonb;
  v_kind text;
  v_target numeric;
  v_seconds numeric(7, 2);
  v_prev_reps int;
  v_prev_seconds numeric(7, 2);
  v_record boolean := false;
  v_met boolean := false;
  v_current int;
  v_unlocked int;
  v_id uuid;
begin
  if v_team is null or not public.can_train(p_player_id) then
    raise exception 'you can only do this for your own player' using errcode = '42501';
  end if;
  -- the same run again (a double tap, a retry): answer with what was saved the first time
  if p_request_id is not null then
    perform pg_advisory_xact_lock(hashtextextended('drill-run:' || p_request_id::text, 0));
    select a.id into v_id from public.home_drill_attempts a
     where a.player_id = p_player_id and a.request_id = p_request_id;
    if v_id is not null then
      return v_id;
    end if;
  end if;
  if p_level is null or p_level not between 1 and 3 then
    raise exception 'there are three levels' using errcode = '22023';
  end if;
  select i.content into v_content
    from public.library_items i
    join public.teams t on t.id = v_team
   where i.id = p_item_id and i.category = 'home' and i.is_published and i.sport = t.sport;
  if v_content is null then
    raise exception 'That is not one of the team''s at-home drills' using errcode = '22023';
  end if;
  v_challenge := v_content #> array['home', 'levels', (p_level - 1)::text, 'challenge'];
  v_kind := case v_challenge ->> 'mode' when 'timer' then 'reps' when 'stopwatch' then 'time' end;
  if v_kind is null then
    raise exception 'That drill level has no challenge' using errcode = '22023';
  end if;
  if jsonb_typeof(v_challenge -> 'target') = 'number' then
    v_target := (v_challenge ->> 'target')::numeric;
  end if;

  if v_kind = 'reps' then
    if p_reps is null or p_seconds is not null or p_reps not between 0 and 9999 then
      raise exception 'This level is scored in reps' using errcode = '22023';
    end if;
    select max(a.reps) into v_prev_reps
      from public.home_drill_attempts a
     where a.player_id = p_player_id and a.item_id = p_item_id and a.level = p_level
       and a.kind = 'reps' and not a.old_course;
    v_record := v_prev_reps is not null and p_reps > v_prev_reps;
    v_met := v_target is not null and p_reps >= v_target;
  else
    v_seconds := round(p_seconds, 2);
    if p_seconds is null or p_reps is not null or v_seconds <= 0 or v_seconds >= 3600 then
      raise exception 'This level is scored by its time' using errcode = '22023';
    end if;
    select min(a.seconds) into v_prev_seconds
      from public.home_drill_attempts a
     where a.player_id = p_player_id and a.item_id = p_item_id and a.level = p_level
       and a.kind = 'time' and not a.old_course;
    v_record := v_prev_seconds is not null and v_seconds < v_prev_seconds;
    v_met := v_target is not null and v_seconds <= v_target;
  end if;

  -- the target unlocks the next level only from the level the child is on
  select coalesce((select o.level from public.home_drill_level_overrides o
                    where o.player_id = p_player_id and o.item_id = p_item_id), 1) into v_current;
  if v_met and p_level = v_current and p_level < 3 then
    v_unlocked := p_level + 1;
    insert into public.home_drill_level_overrides (player_id, item_id, level, set_at, set_by)
    values (p_player_id, p_item_id, v_unlocked, now(), v_uid)
    on conflict (player_id, item_id) do update
      set level = excluded.level, set_at = excluded.set_at, set_by = excluded.set_by;
  end if;

  insert into public.home_drill_attempts
    (player_id, item_id, level, kind, reps, seconds, mode, done_on, recorded_by,
     previous_best_reps, previous_best_seconds, is_record, unlocked_level, request_id)
  values
    (p_player_id, p_item_id, p_level, v_kind,
     case when v_kind = 'reps' then p_reps end, case when v_kind = 'time' then v_seconds end,
     coalesce(p_mode, 'parent'), public.team_today(v_team), v_uid,
     v_prev_reps, v_prev_seconds, v_record, v_unlocked, p_request_id)
  returning id into v_id;

  -- the day's first score is the drill Done for the day; later ones change nothing there
  insert into public.home_drill_completions (player_id, item_id, level, mode)
  values (p_player_id, p_item_id, p_level, coalesce(p_mode, 'parent'))
  on conflict (player_id, item_id, done_on) do nothing;

  return v_id;
end;
$$;
revoke all on function public.record_drill_attempt(uuid, uuid, int, int, numeric, public.drill_mode, uuid) from public, anon;
grant execute on function public.record_drill_attempt(uuid, uuid, int, int, numeric, public.drill_mode, uuid) to authenticated, service_role;

-- ---------- 2. points ----------
-- Internal (granted to nobody): one row per point of a team's players, with the team's day it was
-- earned on. The leaderboard, the champions and Century Club all count these same rows.
create function public.training_points(p_team_id uuid)
returns table (player_id uuid, done_on date, at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select a.player_id, a.done_on, a.created_at
    from public.home_drill_attempts a
    join public.players p on p.id = a.player_id
   where p.team_id = p_team_id
  union all
  -- a Done older than attempts: no attempt for that child, drill and day
  select c.player_id, c.done_on, c.created_at
    from public.home_drill_completions c
    join public.players p on p.id = c.player_id
   where p.team_id = p_team_id
     and not exists (
       select 1 from public.home_drill_attempts a
        where a.player_id = c.player_id and a.item_id = c.item_id and a.done_on = c.done_on
     );
$$;
revoke all on function public.training_points(uuid) from public, anon, authenticated;

-- ---------- 3. the streak, for a list of players ----------
-- Internal (granted to nobody). What `training_streak` counts, without its check of the caller and
-- without storing the longest: the same days, the same carried streak, the same pure function.
create function public.training_streak_counts(p_player_id uuid)
returns table (current_streak int, longest_streak int)
language sql
stable
security definer
set search_path = ''
as $$
  select s.current_streak,
         greatest(s.longest_streak, coalesce((select t.longest_streak from public.player_training t
                                               where t.player_id = p_player_id), 0))
    from public.streak_from_days(
           coalesce((select array_agg(d) from public.training_active_days(p_player_id) d), '{}'),
           public.team_today(public.team_of_player(p_player_id)),
           coalesce((select t.carried_streak from public.player_training t where t.player_id = p_player_id), 0),
           (select t.carried_from from public.player_training t where t.player_id = p_player_id)
         ) s;
$$;
revoke all on function public.training_streak_counts(uuid) from public, anon, authenticated;

-- ---------- who may open a team's leaderboard ----------
create function public.can_see_leaderboard(p_team_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.teams t where t.id = p_team_id and t.sport = 'soccer')
     and (
       public.is_staff(p_team_id)
       or (
         coalesce(public.is_active_member(p_team_id), false)
         and exists (
           select 1 from public.player_guardians g
           join public.players p on p.id = g.player_id
           where g.user_id = (select auth.uid()) and g.status = 'approved'
             and p.team_id = p_team_id and p.archived_at is null
         )
       )
     );
$$;
revoke all on function public.can_see_leaderboard(uuid) from public, anon;
grant execute on function public.can_see_leaderboard(uuid) to authenticated, service_role;

-- The dates of the period a day falls in, and of the one before it.
create function public.training_period(p_period text, p_day date)
returns table (starts_on date, ends_on date, prev_starts_on date, prev_ends_on date)
language sql
immutable
set search_path = ''
as $$
  select s.d, e.d, ps.d, (s.d - 1)
    from (select case p_period
                   when 'week' then date_trunc('week', p_day::timestamp)::date
                   when 'month' then date_trunc('month', p_day::timestamp)::date
                 end as d) s,
         lateral (select case p_period
                   when 'week' then s.d + 6
                   when 'month' then (s.d + interval '1 month' - interval '1 day')::date
                 end as d) e,
         lateral (select case p_period
                   when 'week' then s.d - 7
                   when 'month' then (s.d - interval '1 month')::date
                 end as d) ps;
$$;
revoke all on function public.training_period(text, date) from public, anon;
grant execute on function public.training_period(text, date) to authenticated, service_role;
