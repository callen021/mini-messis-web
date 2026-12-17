-- Practice MVP (D149): a coach award tied to a practice.
--
-- It extends the achievements of D144 rather than adding a second award system:
--   1. a fourth badge category, 'practice', and the `practice_mvp` badge in it (soccer, like the rest);
--   2. `player_achievements.practice_id`, beside `game_id`: the practice an award was given at. The
--      source key is `practice:<practice id>`, so the existing unique rule already means one per
--      player per practice, and any number of players at one practice;
--   3. `award_practice_achievement` / `revoke_practice_achievement`, the practice twins of the game
--      pair, for the same people (coaches and assistant coaches);
--   4. `award_game_achievement` now takes game badges only: until now any coach badge would do,
--      which would have let Practice MVP be given for a game.
--
-- Who can receive it: a player on the roster who is not marked Out for that practice, by the
-- practice's own reply (`event_rsvps`). That is a reply, not a roll call: a player nobody marked
-- Out is taken as there. The Team tab's "out" switch is today's flag and says nothing about a
-- past practice, so it is not read here.
--
-- It adds no leaderboard points (those come from `training_points`, drills only), and the
-- automatic sync never touches a coach award.

-- ---------- 1. the category and the badge ----------
alter table public.achievements drop constraint achievements_category_check;
alter table public.achievements add constraint achievements_category_check
  check (category in ('game', 'practice', 'training', 'championship'));

insert into public.achievements
  (key, sport, category, name, description, qualification, award_type, repeatable, permanent, image, sort_order)
values
  ('practice_mvp', 'soccer', 'practice', 'Practice MVP',
   'For effort, focus and a great attitude at practice.',
   'Awarded by a coach to players who were at that practice',
   'coach', true, false, 'practice-mvp.png', 95);

-- ---------- 2. the practice an award was given at ----------
-- The app cancels practices and never deletes them; the cascade is for a platform admin's hard
-- delete and for a team that is deleted.
alter table public.player_achievements
  add column practice_id uuid references public.practices(id) on delete cascade;
alter table public.player_achievements add constraint player_achievements_one_event
  check (game_id is null or practice_id is null);
create index player_achievements_practice_idx on public.player_achievements (practice_id)
  where practice_id is not null;

-- ---------- 3. giving it and taking it back ----------
create function public.award_practice_achievement(p_practice_id uuid, p_player_id uuid, p_key text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_p public.practices%rowtype;
  v_tz text;
begin
  select * into v_p from public.practices pr where pr.id = p_practice_id;
  if v_p.id is null or not public.is_staff(v_p.team_id) then
    raise exception 'only a coach or assistant coach can give an award' using errcode = '42501';
  end if;
  if not exists (
    select 1 from public.achievements a
    join public.teams t on t.id = v_p.team_id
    where a.key = p_key and a.award_type = 'coach' and a.category = 'practice'
      and (a.sport is null or a.sport = t.sport)
  ) then
    raise exception 'that is not an award a coach gives at a practice' using errcode = '22023';
  end if;
  if v_p.status = 'cancelled' then
    raise exception 'That practice was cancelled' using errcode = 'P0005';
  end if;
  -- from the start time on; a practice with no start time, from the start of its day (the same
  -- rule as "We went")
  select coalesce(t.timezone, 'UTC') into v_tz from public.teams t where t.id = v_p.team_id;
  if (v_p.practice_date + coalesce(v_p.start_time, time '00:00')) > (now() at time zone v_tz) then
    raise exception 'An award can be given once the practice has started' using errcode = 'P0005';
  end if;
  if not exists (
    select 1 from public.players pl
    where pl.id = p_player_id and pl.team_id = v_p.team_id and pl.archived_at is null
  ) then
    raise exception 'that player is not on this team''s roster' using errcode = '22023';
  end if;
  if exists (
    select 1 from public.event_rsvps r
    where r.practice_id = p_practice_id and r.player_id = p_player_id and r.status = 'out'
  ) then
    raise exception 'That player is marked Out for this practice' using errcode = 'P0005';
  end if;
  insert into public.player_achievements
    (player_id, achievement_key, source_key, earned_on, practice_id, awarded_by)
  values
    (p_player_id, p_key, 'practice:' || p_practice_id, v_p.practice_date, p_practice_id, (select auth.uid()))
  on conflict (player_id, achievement_key, source_key) do nothing;
end;
$$;
revoke all on function public.award_practice_achievement(uuid, uuid, text) from public, anon;
grant execute on function public.award_practice_achievement(uuid, uuid, text) to authenticated, service_role;

-- Taking one back has none of the giving rules: whoever holds it can lose it, whatever happened
-- to the practice or the player since.
create function public.revoke_practice_achievement(p_practice_id uuid, p_player_id uuid, p_key text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_team uuid;
begin
  select pr.team_id into v_team from public.practices pr where pr.id = p_practice_id;
  if v_team is null or not public.is_staff(v_team) then
    raise exception 'only a coach or assistant coach can take back an award' using errcode = '42501';
  end if;
  delete from public.player_achievements pa
   using public.achievements a
   where a.key = pa.achievement_key and a.award_type = 'coach'
     and pa.practice_id = p_practice_id and pa.player_id = p_player_id and pa.achievement_key = p_key;
end;
$$;
revoke all on function public.revoke_practice_achievement(uuid, uuid, text) from public, anon;
grant execute on function public.revoke_practice_achievement(uuid, uuid, text) to authenticated, service_role;

-- ---------- 4. game awards are game badges ----------
-- Unchanged but for `a.category = 'game'`.
create or replace function public.award_game_achievement(p_game_id uuid, p_player_id uuid, p_key text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_g public.games%rowtype;
begin
  select * into v_g from public.games g where g.id = p_game_id;
  if v_g.id is null or not public.is_staff(v_g.team_id) then
    raise exception 'only a coach or assistant coach can give an award' using errcode = '42501';
  end if;
  if not exists (
    select 1 from public.achievements a
    join public.teams t on t.id = v_g.team_id
    where a.key = p_key and a.award_type = 'coach' and a.category = 'game'
      and (a.sport is null or a.sport = t.sport)
  ) then
    raise exception 'that is not an award a coach gives' using errcode = '22023';
  end if;
  if v_g.status = 'upcoming' then
    raise exception 'An award can be given once the game has started' using errcode = 'P0005';
  end if;
  if public.team_of_player(p_player_id) is distinct from v_g.team_id then
    raise exception 'that player is on another team' using errcode = '22023';
  end if;
  insert into public.player_achievements (player_id, achievement_key, source_key, earned_on, game_id, awarded_by)
  values (p_player_id, p_key, 'game:' || p_game_id, v_g.game_date, p_game_id, (select auth.uid()))
  on conflict (player_id, achievement_key, source_key) do nothing;
end;
$$;
