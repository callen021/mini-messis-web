-- =====================================================================================================
-- Roll back the Team Leaderboard and the Trophy Cabinet (D144): undoes the two migrations
--   20261215000100_training_leaderboard.sql
--   20261215000200_achievements.sql
--
-- Run in the Supabase dashboard: SQL Editor -> New query -> paste -> Run (as `postgres`).
-- Put the app back first (revert the merge on main and let it deploy), then run this: the D144 app
-- calls functions this script removes.
--
-- What it does, in ONE transaction:
--   1. Drops the D144 functions and the two tables `achievements` and `player_achievements`.
--      Every badge earned is lost, including Golden Glove and The Wall, which coaches gave by hand
--      and nothing can work out again. The automatic ones come back if D144 is applied again.
--   2. Puts `record_drill_attempt` back as it was in D140 (six arguments) and drops
--      `home_drill_attempts.request_id`.
--   3. Forgets the two migrations, so `npm run db:push` would apply them again later.
--
-- What it does NOT touch: drill attempts, Dones, streaks, games, goals, players, or any other row.
-- Safe to run twice (everything is `if exists`).
--
-- Practice MVP (D149, 20261216000100_practice_mvp.sql) is built on these tables, so this script
-- takes it out too. To remove Practice MVP alone, run scripts/rollback-practice-mvp.sql instead.
-- =====================================================================================================
begin;

drop function if exists public.revoke_practice_achievement(uuid, uuid, text);
drop function if exists public.award_practice_achievement(uuid, uuid, text);
drop function if exists public.achievement_backfill();
drop function if exists public.achievement_backfill_preview();
drop function if exists public.revoke_game_achievement(uuid, uuid, text);
drop function if exists public.award_game_achievement(uuid, uuid, text);
drop function if exists public.team_training_leaderboard(uuid, text);
drop function if exists public.player_trophies(uuid);
drop function if exists public.sync_team_achievements(uuid);
drop function if exists public.achievement_candidates(uuid);
drop function if exists public.streak_reached_on(date[], date, int, date, int);
drop table if exists public.player_achievements;
drop function if exists public.can_see_trophies(uuid);
drop table if exists public.achievements;

drop function if exists public.training_period(text, date);
drop function if exists public.can_see_leaderboard(uuid);
drop function if exists public.training_streak_counts(uuid);
drop function if exists public.training_points(uuid);

drop function if exists public.record_drill_attempt(uuid, uuid, int, int, numeric, public.drill_mode, uuid);
drop index if exists public.home_drill_attempts_request_idx;
alter table public.home_drill_attempts drop column if exists request_id;

-- record_drill_attempt exactly as 20261120000300_drill_challenges.sql (D140) made it
create or replace function public.record_drill_attempt(
  p_player_id uuid,
  p_item_id uuid,
  p_level int,
  p_reps int default null,
  p_seconds numeric default null,
  p_mode public.drill_mode default 'parent'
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
     previous_best_reps, previous_best_seconds, is_record, unlocked_level)
  values
    (p_player_id, p_item_id, p_level, v_kind,
     case when v_kind = 'reps' then p_reps end, case when v_kind = 'time' then v_seconds end,
     coalesce(p_mode, 'parent'), public.team_today(v_team), v_uid,
     v_prev_reps, v_prev_seconds, v_record, v_unlocked)
  returning id into v_id;

  -- the day's first score is the drill Done for the day; later ones change nothing there
  insert into public.home_drill_completions (player_id, item_id, level, mode)
  values (p_player_id, p_item_id, p_level, coalesce(p_mode, 'parent'))
  on conflict (player_id, item_id, done_on) do nothing;

  return v_id;
end;
$$;
revoke all on function public.record_drill_attempt(uuid, uuid, int, int, numeric, public.drill_mode) from public, anon;
grant execute on function public.record_drill_attempt(uuid, uuid, int, int, numeric, public.drill_mode) to authenticated, service_role;

delete from supabase_migrations.schema_migrations where version in ('20261215000100', '20261215000200', '20261216000100');

notify pgrst, 'reload schema';
commit;
