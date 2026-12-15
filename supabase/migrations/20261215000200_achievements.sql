-- Trophy Cabinet and Training Champions (D144), soccer only.
--
-- `achievements` is the list of badges: one row each, with the sport it belongs to (another sport
-- is more rows, no new tables). `player_achievements` is what a player has earned: one row per
-- qualifying event, told apart by `source_key`, so the same event can never be awarded twice:
--   once                     a one-time badge
--   goal:<score event id>    one goal            assist:<score event id>   one assist
--   game:<game id>           once per game       week:<monday>, month:<yyyy-mm>   a champion
--
-- Automatic badges are not written when the thing happens. `sync_team_achievements` works out
-- what a team's players should hold from the records as they stand, adds what is missing and
-- removes what no longer qualifies, so a goal edited or removed after a game takes its badges
-- with it. It runs when the leaderboard or a trophy cabinet is opened, which is also how a week or
-- month that has ended gets its champions: there is no scheduled job. The two streak badges are
-- the exception: once earned they stay.
--
-- Coach awards (Golden Glove, The Wall) are given and taken back by the team's coaches and
-- assistant coaches for one game, through the two functions at the end. Nothing writes either
-- table directly.
--
-- Who sees a player's trophies: the team's coaches and assistant coaches, and the child's
-- confirmed parent (the same rule as the rest of at-home training).

-- ---------- the badges ----------
create table public.achievements (
  key            text primary key check (key ~ '^[a-z0-9_]{1,40}$'),
  -- null would mean every sport
  sport          public.sport,
  category       text not null check (category in ('game', 'training', 'championship')),
  name           text not null check (length(trim(name)) between 1 and 40),
  description    text not null,
  qualification  text not null,
  award_type     text not null check (award_type in ('automatic', 'coach')),
  repeatable     boolean not null default false,
  -- kept once earned, whatever happens to the records it came from (the streak badges)
  permanent      boolean not null default false,
  -- file name of the artwork, the same in /badges and /badges/small
  image          text not null check (image ~ '^[a-z0-9-]+\.png$'),
  sort_order     int not null default 0,
  created_at     timestamptz not null default now()
);
alter table public.achievements enable row level security;
create policy achievements_read on public.achievements for select to authenticated using (true);
revoke insert, update, delete on public.achievements from anon, authenticated;

insert into public.achievements
  (key, sport, category, name, description, qualification, award_type, repeatable, permanent, image, sort_order)
values
  ('first_goal', 'soccer', 'game', 'First Goal', 'Scored your first goal.', 'First recorded goal', 'automatic', false, false, 'first-goal.png', 10),
  ('goal', 'soccer', 'game', 'Goal', 'Scored a goal.', 'Each recorded goal', 'automatic', true, false, 'goal.png', 20),
  ('hat_trick', 'soccer', 'game', 'Hat Trick', 'Three or more goals in one game.', 'Three or more goals in a single game', 'automatic', true, false, 'hat-trick.png', 30),
  ('first_assist', 'soccer', 'game', 'First Assist', 'Set up your first goal.', 'First recorded assist', 'automatic', false, false, 'first-assist.png', 40),
  ('assist', 'soccer', 'game', 'Assist', 'Set up a goal.', 'Each recorded assist', 'automatic', true, false, 'assist.png', 50),
  ('playmaker', 'soccer', 'game', 'Playmaker', 'Three or more assists in one game.', 'Three or more assists in a single game', 'automatic', true, false, 'playmaker.png', 60),
  ('golden_glove', 'soccer', 'game', 'Golden Glove', 'Outstanding game in goal.', 'Awarded by a coach for goalkeeping in a game', 'coach', true, false, 'golden-glove.png', 70),
  ('the_wall', 'soccer', 'game', 'The Wall', 'Outstanding game on defense.', 'Awarded by a coach for defending in a game', 'coach', true, false, 'the-wall.png', 80),
  ('clean_sheet', 'soccer', 'game', 'Clean Sheet', 'The other team did not score.', 'Played in a finished game where the opponent scored zero', 'automatic', true, false, 'clean-sheet.png', 90),
  ('getting_started', 'soccer', 'training', 'Getting Started', 'Finished your first drill.', 'First counted drill attempt', 'automatic', false, false, 'getting-started.png', 100),
  ('on_fire', 'soccer', 'training', 'On Fire', 'Seven days in a row.', 'Reach a 7-day training streak', 'automatic', false, true, 'on-fire.png', 110),
  ('unstoppable', 'soccer', 'training', 'Unstoppable', 'Thirty days in a row.', 'Reach a 30-day training streak', 'automatic', false, true, 'unstoppable.png', 120),
  ('century_club', 'soccer', 'training', 'Century Club', '100 drills done.', '100 counted drill attempts', 'automatic', false, false, 'century-club.png', 130),
  ('weekly_training_champion', 'soccer', 'championship', 'Weekly Training Champion', 'Most drills on the team this week.', 'Highest team drill count for a Monday-Sunday week', 'automatic', true, false, 'weekly-training-champion.png', 140),
  ('monthly_training_champion', 'soccer', 'championship', 'Monthly Training Champion', 'Most drills on the team this month.', 'Highest team drill count for a calendar month', 'automatic', true, false, 'monthly-training-champion.png', 150);

-- ---------- who may see a player's trophies ----------
create function public.can_see_trophies(p_player_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.can_see_training(p_player_id)
     and exists (
       select 1 from public.players p
       join public.teams t on t.id = p.team_id
       where p.id = p_player_id and t.sport = 'soccer'
     );
$$;
revoke all on function public.can_see_trophies(uuid) from public, anon;
grant execute on function public.can_see_trophies(uuid) to authenticated, service_role;

-- ---------- what players have earned ----------
create table public.player_achievements (
  id               uuid primary key default gen_random_uuid(),
  player_id        uuid not null references public.players(id) on delete cascade,
  achievement_key  text not null references public.achievements(key) on delete cascade,
  source_key       text not null default 'once' check (length(source_key) between 1 and 80),
  earned_on        date not null,
  -- the game it was earned in, when there is one: deleting the game takes the badge with it
  game_id          uuid references public.games(id) on delete cascade,
  -- the coach who gave it; null for an automatic badge
  awarded_by       uuid references auth.users(id) on delete set null,
  created_at       timestamptz not null default now(),
  unique (player_id, achievement_key, source_key)
);
create index player_achievements_game_idx on public.player_achievements (game_id) where game_id is not null;

alter table public.player_achievements enable row level security;
create policy player_achievements_read on public.player_achievements for select to authenticated
  using (public.can_see_trophies(player_id));
-- nobody writes rows directly: the sync and the two award functions are the only paths
revoke insert, update, delete on public.player_achievements from anon, authenticated;

-- ---------- the day a streak first reached a length ----------
-- The walk of `streak_from_days` (D138), stopping at the first day the count is p_length. Null
-- when the days on record never show it (a streak carried from before the strict rule has no days).
create function public.streak_reached_on(
  p_days date[],
  p_today date,
  p_carried int,
  p_carried_from date,
  p_length int
)
returns date
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_day date;
  v_count int := 0;
begin
  if coalesce(p_carried, 0) > 0 and p_carried_from is not null and p_carried_from <= p_today then
    v_day := p_carried_from;
    v_count := p_carried;
    if v_count >= p_length then
      return null;  -- reached before the days on record begin
    end if;
  else
    select min(d) into v_day from unnest(p_days) d where d <= p_today;
  end if;
  if v_day is null then
    return null;
  end if;
  while v_day <= p_today loop
    if v_day = any (p_days) then
      v_count := v_count + 1;
      if v_count >= p_length then
        return v_day;
      end if;
    elsif v_day < p_today then
      v_count := 0;
    end if;
    v_day := v_day + 1;
  end loop;
  return null;
end;
$$;
revoke all on function public.streak_reached_on(date[], date, int, date, int) from public, anon, authenticated;

-- ---------- everything a team's players should hold, from the records as they stand ----------
-- Internal (granted to nobody). Automatic badges only; a soccer team only.
create function public.achievement_candidates(p_team_id uuid)
returns table (player_id uuid, achievement_key text, source_key text, earned_on date, game_id uuid)
language sql
stable
security definer
set search_path = ''
as $$
  with team as (
    select t.id, public.team_today(t.id) as today
      from public.teams t where t.id = p_team_id and t.sport = 'soccer'
  ),
  -- our goals with a named scorer, in the order they happened
  goals as (
    select e.id, e.game_id, g.game_date, e.scorer_player_id, e.assist_player_id,
           e.occurred_at, e.created_at
      from public.score_events e
      join public.games g on g.id = e.game_id
      join team on team.id = g.team_id
     where e.side = 'us' and e.event_type = 'goal'
  ),
  scored as (
    select gl.*, row_number() over (partition by gl.scorer_player_id
                                    order by gl.game_date, gl.occurred_at, gl.created_at, gl.id) as n
      from goals gl where gl.scorer_player_id is not null
  ),
  assisted as (
    select gl.*, row_number() over (partition by gl.assist_player_id
                                    order by gl.game_date, gl.occurred_at, gl.created_at, gl.id) as n
      from goals gl where gl.assist_player_id is not null
  ),
  -- finished games the other team did not score in
  shutouts as (
    select g.id, g.game_date
      from public.games g
      join team on team.id = g.team_id
     where g.status = 'done'
       and not exists (select 1 from public.score_events e where e.game_id = g.id and e.side = 'them')
  ),
  -- who took part: playing time on the clock, or a place in a period of the game's lineup for a
  -- player not marked unavailable for that game
  played as (
    select distinct s.id as game_id, s.game_date, x.player_id
      from shutouts s
      cross join lateral (
        select st.player_id from public.stints st where st.game_id = s.id
        union
        select ls.player_id
          from public.lineups l
          join public.lineup_slots ls on ls.lineup_id = l.id
         where l.game_id = s.id and ls.player_id is not null
           and not exists (
             select 1 from public.game_players gp
              where gp.game_id = s.id and gp.player_id = ls.player_id and not gp.available
           )
      ) x
  ),
  points as (
    select tp.player_id, tp.done_on,
           row_number() over (partition by tp.player_id order by tp.done_on, tp.at) as n
      from team, public.training_points(team.id) tp
  ),
  weeks as (
    select pt.player_id, date_trunc('week', pt.done_on::timestamp)::date as starts_on, count(*) as n
      from points pt group by 1, 2
  ),
  week_top as (
    select w.*, rank() over (partition by w.starts_on order by w.n desc) as r
      from weeks w, team
     where w.starts_on + 6 < team.today   -- a week that has ended
  ),
  months as (
    select pt.player_id, date_trunc('month', pt.done_on::timestamp)::date as starts_on, count(*) as n
      from points pt group by 1, 2
  ),
  month_top as (
    select m.*, rank() over (partition by m.starts_on order by m.n desc) as r
      from months m, team
     where (m.starts_on + interval '1 month')::date <= team.today   -- a month that has ended
  ),
  -- the streak of everyone with a day that counted or a stored streak
  streaks as (
    select p.id as player_id, team.today, c.longest_streak,
           coalesce((select array_agg(d) from public.training_active_days(p.id) d), '{}') as days,
           coalesce(t.carried_streak, 0) as carried, t.carried_from
      from public.players p
      join team on team.id = p.team_id
      left join public.player_training t on t.player_id = p.id
      cross join lateral public.training_streak_counts(p.id) c
     where c.longest_streak >= 7
  )
  select s.scorer_player_id, 'goal', 'goal:' || s.id, s.game_date, s.game_id from scored s
  union all
  select s.scorer_player_id, 'first_goal', 'once', s.game_date, s.game_id from scored s where s.n = 1
  union all
  select s.scorer_player_id, 'hat_trick', 'game:' || s.game_id, min(s.game_date), s.game_id
    from scored s group by s.scorer_player_id, s.game_id having count(*) >= 3
  union all
  select a.assist_player_id, 'assist', 'assist:' || a.id, a.game_date, a.game_id from assisted a
  union all
  select a.assist_player_id, 'first_assist', 'once', a.game_date, a.game_id from assisted a where a.n = 1
  union all
  select a.assist_player_id, 'playmaker', 'game:' || a.game_id, min(a.game_date), a.game_id
    from assisted a group by a.assist_player_id, a.game_id having count(*) >= 3
  union all
  select pl.player_id, 'clean_sheet', 'game:' || pl.game_id, pl.game_date, pl.game_id from played pl
  union all
  select pt.player_id, 'getting_started', 'once', pt.done_on, null from points pt where pt.n = 1
  union all
  select pt.player_id, 'century_club', 'once', pt.done_on, null from points pt where pt.n = 100
  union all
  select w.player_id, 'weekly_training_champion', 'week:' || to_char(w.starts_on, 'YYYY-MM-DD'), w.starts_on + 6, null
    from week_top w where w.r = 1
  union all
  select m.player_id, 'monthly_training_champion', 'month:' || to_char(m.starts_on, 'YYYY-MM'),
         (m.starts_on + interval '1 month' - interval '1 day')::date, null
    from month_top m where m.r = 1
  union all
  -- the day the streak reached seven, or today when the days on record cannot say
  select s.player_id, 'on_fire', 'once',
         coalesce(public.streak_reached_on(s.days, s.today, s.carried, s.carried_from, 7), s.today), null
    from streaks s
  union all
  select s.player_id, 'unstoppable', 'once',
         coalesce(public.streak_reached_on(s.days, s.today, s.carried, s.carried_from, 30), s.today), null
    from streaks s where s.longest_streak >= 30;
$$;
revoke all on function public.achievement_candidates(uuid) from public, anon, authenticated;

-- ---------- make a team's automatic badges match its records ----------
-- Internal (granted to nobody): the functions that read trophies call it. Safe to run any number
-- of times. Adds what is missing, corrects a date that moved, and removes an automatic badge
-- whose event is gone. A permanent badge is only ever added.
create function public.sync_team_achievements(p_team_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.teams t where t.id = p_team_id and t.sport = 'soccer') then
    return;
  end if;
  -- two people opening the leaderboard at once work one after the other
  perform pg_advisory_xact_lock(hashtextextended('achievements:' || p_team_id::text, 0));

  insert into public.player_achievements (player_id, achievement_key, source_key, earned_on, game_id)
  select c.player_id, c.achievement_key, c.source_key, c.earned_on, c.game_id
    from public.achievement_candidates(p_team_id) c
    join public.achievements a on a.key = c.achievement_key
   where a.permanent
  on conflict (player_id, achievement_key, source_key) do nothing;

  insert into public.player_achievements (player_id, achievement_key, source_key, earned_on, game_id)
  select c.player_id, c.achievement_key, c.source_key, c.earned_on, c.game_id
    from public.achievement_candidates(p_team_id) c
    join public.achievements a on a.key = c.achievement_key
   where not a.permanent
  on conflict (player_id, achievement_key, source_key) do update
    set earned_on = excluded.earned_on, game_id = excluded.game_id
    where public.player_achievements.earned_on is distinct from excluded.earned_on
       or public.player_achievements.game_id is distinct from excluded.game_id;

  delete from public.player_achievements pa
   using public.players p, public.achievements a
   where p.id = pa.player_id and p.team_id = p_team_id
     and a.key = pa.achievement_key and a.award_type = 'automatic' and not a.permanent
     and (pa.player_id, pa.achievement_key, pa.source_key) not in (
       select c.player_id, c.achievement_key, c.source_key from public.achievement_candidates(p_team_id) c
     );
end;
$$;
revoke all on function public.sync_team_achievements(uuid) from public, anon, authenticated;

-- ---------- a player's trophies ----------
-- One row per badge the player holds: how many times, and the first and latest day.
create function public.player_trophies(p_player_id uuid)
returns table (achievement_key text, times int, first_earned_on date, last_earned_on date)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.can_see_trophies(p_player_id) then
    raise exception 'you cannot see this player''s trophies' using errcode = '42501';
  end if;
  perform public.sync_team_achievements(public.team_of_player(p_player_id));
  return query
    select pa.achievement_key, count(*)::int, min(pa.earned_on), max(pa.earned_on)
      from public.player_achievements pa
     where pa.player_id = p_player_id
     group by pa.achievement_key;
end;
$$;
revoke all on function public.player_trophies(uuid) from public, anon;
grant execute on function public.player_trophies(uuid) to authenticated, service_role;

-- ---------- the leaderboard ----------
-- A week or a month of a team's at-home drills. `rows` is the roster, most drills first, each with
-- only what the table shows; `champions` is who won the period before this one.
create function public.team_training_leaderboard(p_team_id uuid, p_period text default 'week')
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_today date;
  v_p record;
  v_key text;
  v_rows jsonb;
  v_champions jsonb;
begin
  if p_team_id is null or not public.can_see_leaderboard(p_team_id) then
    raise exception 'you cannot see this team''s leaderboard' using errcode = '42501';
  end if;
  if p_period is null or p_period not in ('week', 'month') then
    raise exception 'the leaderboard is by week or by month' using errcode = '22023';
  end if;
  v_today := public.team_today(p_team_id);
  select * into v_p from public.training_period(p_period, v_today);
  -- a period that has ended gets its champions here
  perform public.sync_team_achievements(p_team_id);

  select coalesce(jsonb_agg(jsonb_build_object(
           'player_id', r.id, 'name', r.name, 'drills', r.drills, 'rank', r.rnk,
           'streak', r.streak, 'mine', r.mine
         ) order by r.drills desc, r.name, r.id), '[]'::jsonb)
    into v_rows
    from (
      select p.id,
             trim(p.first_name || ' ' || coalesce(p.last_name, '')) as name,
             coalesce(n.n, 0) as drills,
             rank() over (order by coalesce(n.n, 0) desc)::int as rnk,
             (select c.current_streak from public.training_streak_counts(p.id) c) as streak,
             public.is_guardian_of(p.id) as mine
        from public.players p
        left join (
          select tp.player_id, count(*)::int as n
            from public.training_points(p_team_id) tp
           where tp.done_on between v_p.starts_on and v_p.ends_on
           group by tp.player_id
        ) n on n.player_id = p.id
       where p.team_id = p_team_id and p.archived_at is null
    ) r;

  v_key := case p_period
             when 'week' then 'week:' || to_char(v_p.prev_starts_on, 'YYYY-MM-DD')
             else 'month:' || to_char(v_p.prev_starts_on, 'YYYY-MM')
           end;
  select coalesce(jsonb_agg(jsonb_build_object(
           'player_id', p.id,
           'name', trim(p.first_name || ' ' || coalesce(p.last_name, '')),
           'drills', (select count(*)::int from public.training_points(p_team_id) tp
                       where tp.player_id = p.id
                         and tp.done_on between v_p.prev_starts_on and v_p.prev_ends_on)
         ) order by p.first_name, p.id), '[]'::jsonb)
    into v_champions
    from public.player_achievements pa
    join public.players p on p.id = pa.player_id
   where p.team_id = p_team_id
     and pa.achievement_key = case p_period when 'week' then 'weekly_training_champion'
                                            else 'monthly_training_champion' end
     and pa.source_key = v_key;

  return jsonb_build_object(
    'period', p_period, 'today', v_today,
    'starts_on', v_p.starts_on, 'ends_on', v_p.ends_on,
    'previous', jsonb_build_object(
      'starts_on', v_p.prev_starts_on, 'ends_on', v_p.prev_ends_on, 'champions', v_champions
    ),
    'rows', v_rows
  );
end;
$$;
revoke all on function public.team_training_leaderboard(uuid, text) from public, anon;
grant execute on function public.team_training_leaderboard(uuid, text) to authenticated, service_role;

-- ---------- coach awards ----------
-- Golden Glove and The Wall: one game, one player, at most once each. The game must have started.
create function public.award_game_achievement(p_game_id uuid, p_player_id uuid, p_key text)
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
    where a.key = p_key and a.award_type = 'coach' and (a.sport is null or a.sport = t.sport)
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
revoke all on function public.award_game_achievement(uuid, uuid, text) from public, anon;
grant execute on function public.award_game_achievement(uuid, uuid, text) to authenticated, service_role;

create function public.revoke_game_achievement(p_game_id uuid, p_player_id uuid, p_key text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_team uuid := public.team_of_game(p_game_id);
begin
  if v_team is null or not public.is_staff(v_team) then
    raise exception 'only a coach or assistant coach can take back an award' using errcode = '42501';
  end if;
  delete from public.player_achievements pa
   using public.achievements a
   where a.key = pa.achievement_key and a.award_type = 'coach'
     and pa.game_id = p_game_id and pa.player_id = p_player_id and pa.achievement_key = p_key;
end;
$$;
revoke all on function public.revoke_game_achievement(uuid, uuid, text) from public, anon;
grant execute on function public.revoke_game_achievement(uuid, uuid, text) to authenticated, service_role;

-- ---------- the backfill, and a look at it first ----------
-- For the SQL editor only (granted to nobody). The preview reads and writes nothing: what a sync
-- of every soccer team would add today, by team and badge. The backfill is that sync; running it
-- again changes nothing.
create function public.achievement_backfill_preview()
returns table (team text, achievement text, awards int, players int)
language sql
stable
security definer
set search_path = ''
as $$
  select t.name, a.name, count(*)::int, count(distinct c.player_id)::int
    from public.teams t
    cross join lateral public.achievement_candidates(t.id) c
    join public.achievements a on a.key = c.achievement_key
   where t.sport = 'soccer'
     and not exists (
       select 1 from public.player_achievements pa
        where pa.player_id = c.player_id and pa.achievement_key = c.achievement_key
          and pa.source_key = c.source_key
     )
   group by t.name, a.name, a.sort_order
   order by t.name, a.sort_order;
$$;
revoke all on function public.achievement_backfill_preview() from public, anon, authenticated;

create function public.achievement_backfill()
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_team uuid;
  v_before int;
begin
  select count(*) into v_before from public.player_achievements;
  for v_team in select t.id from public.teams t where t.sport = 'soccer' loop
    perform public.sync_team_achievements(v_team);
  end loop;
  return (select count(*) from public.player_achievements) - v_before;
end;
$$;
revoke all on function public.achievement_backfill() from public, anon, authenticated;
