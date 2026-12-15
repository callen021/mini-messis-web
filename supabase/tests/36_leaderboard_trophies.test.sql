-- Team Training Leaderboard and Trophy Cabinet (pgTAP, D144): points (every attempt, an old Done
-- with no attempt, one run saved once), weeks and months, champions (ties, empty and unfinished
-- periods), the badges and their counts, reconciling after an edit, coach awards, the backfill
-- twice, and who may see what.
begin;
create extension if not exists pgtap with schema extensions;
select plan(99);

create or replace function pg_temp.mk_user(p_id uuid, p_email text)
returns void language plpgsql as $$
begin
  insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at, confirmation_token, recovery_token, email_change_token_new, email_change)
  values ('00000000-0000-0000-0000-000000000000', p_id, 'authenticated', 'authenticated', p_email, 'x', now(), '{"provider":"email","providers":["email"]}', '{}', now(), now(), '', '', '', '');
end $$;
create or replace function pg_temp.login(p_id uuid)
returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_id, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;
create or replace function pg_temp.logout()
returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', '', true);
  perform set_config('role', 'postgres', true);
end $$;
-- how many of a badge a player holds (read as postgres)
create or replace function pg_temp.held(p_player uuid, p_key text)
returns int language sql as $$
  select count(*)::int from public.player_achievements where player_id = p_player and achievement_key = p_key;
$$;
-- a leaderboard row's field, by player
create or replace function pg_temp.lb(p_board jsonb, p_player uuid, p_field text)
returns text language sql as $$
  select r ->> p_field from jsonb_array_elements(p_board -> 'rows') r where r ->> 'player_id' = p_player::text;
$$;

-- 1 coach · 2 assistant · 3 parent of A (confirmed) · 4 parent of B (confirmed) · 5 parent of B (unconfirmed)
-- 6 coach of another soccer team · 7 platform admin · 8 coach of a basketball team
select pg_temp.mk_user('db000000-0000-0000-0000-000000000001', 'coach-lb@test.com');
select pg_temp.mk_user('db000000-0000-0000-0000-000000000002', 'assistant-lb@test.com');
select pg_temp.mk_user('db000000-0000-0000-0000-000000000003', 'parent-a-lb@test.com');
select pg_temp.mk_user('db000000-0000-0000-0000-000000000004', 'parent-b-lb@test.com');
select pg_temp.mk_user('db000000-0000-0000-0000-000000000005', 'parent-b2-lb@test.com');
select pg_temp.mk_user('db000000-0000-0000-0000-000000000006', 'coach-other-lb@test.com');
select pg_temp.mk_user('db000000-0000-0000-0000-000000000007', 'admin-lb@test.com');
select pg_temp.mk_user('db000000-0000-0000-0000-000000000008', 'coach-hoops-lb@test.com');
update public.profiles set is_platform_admin = true where id = 'db000000-0000-0000-0000-000000000007';
create temp table ctx (k text primary key, v uuid);
grant all on ctx to authenticated;
create temp table board (k text primary key, j jsonb);
grant all on board to authenticated;
select pg_temp.login('db000000-0000-0000-0000-000000000007');
insert into ctx select 'team', public.create_team('Leaders FC', 'soccer', 3, true, 1, '{}'::jsonb, '[{"formation_name":"1-1","slots":[{"position_role":"ST","position_code":"ST"},{"position_role":"DEF","position_code":"SW"},{"position_role":"GK","position_code":"GK"}]}]'::jsonb);
insert into ctx select 'other', public.create_team('Rivals FC', 'soccer', 3, true, 1, '{}'::jsonb, '[{"formation_name":"1-1","slots":[{"position_role":"ST","position_code":"ST"},{"position_role":"DEF","position_code":"SW"},{"position_role":"GK","position_code":"GK"}]}]'::jsonb);
insert into ctx select 'hoops', public.create_team('Hoops', 'soccer', 3, true, 1, '{}'::jsonb, '[{"formation_name":"1-1","slots":[{"position_role":"ST","position_code":"ST"},{"position_role":"DEF","position_code":"SW"},{"position_role":"GK","position_code":"GK"}]}]'::jsonb);
select public.admin_add_member((select v from ctx where k = 'team'), 'coach-lb@test.com', 'coach');
select public.admin_add_member((select v from ctx where k = 'team'), 'assistant-lb@test.com', 'assistant');
select public.admin_add_member((select v from ctx where k = 'team'), 'parent-a-lb@test.com', 'parent');
select public.admin_add_member((select v from ctx where k = 'team'), 'parent-b-lb@test.com', 'parent');
select public.admin_add_member((select v from ctx where k = 'team'), 'parent-b2-lb@test.com', 'parent');
select public.admin_add_member((select v from ctx where k = 'other'), 'coach-other-lb@test.com', 'coach');
select public.admin_add_member((select v from ctx where k = 'hoops'), 'coach-hoops-lb@test.com', 'coach');
select pg_temp.logout();
alter table public.teams disable trigger user;
update public.teams set sport = 'basketball' where id = (select v from ctx where k = 'hoops');
alter table public.teams enable trigger user;
-- A, B, C and D on the roster · E no longer on it · X on the other soccer team · H plays basketball
insert into public.players (id, team_id, first_name) values
  ('eb000000-0000-0000-0000-00000000000a', (select v from ctx where k = 'team'), 'Kid A'),
  ('eb000000-0000-0000-0000-00000000000b', (select v from ctx where k = 'team'), 'Kid B'),
  ('eb000000-0000-0000-0000-00000000000c', (select v from ctx where k = 'team'), 'Kid C'),
  ('eb000000-0000-0000-0000-00000000000d', (select v from ctx where k = 'team'), 'Kid D'),
  ('eb000000-0000-0000-0000-00000000000e', (select v from ctx where k = 'team'), 'Kid E'),
  ('eb000000-0000-0000-0000-0000000000f1', (select v from ctx where k = 'other'), 'Kid X'),
  ('eb000000-0000-0000-0000-0000000000f2', (select v from ctx where k = 'hoops'), 'Kid H');
update public.players set archived_at = now() where id = 'eb000000-0000-0000-0000-00000000000e';
insert into public.player_guardians (player_id, user_id, status) values
  ('eb000000-0000-0000-0000-00000000000a', 'db000000-0000-0000-0000-000000000003', 'approved'),
  ('eb000000-0000-0000-0000-00000000000b', 'db000000-0000-0000-0000-000000000004', 'approved'),
  ('eb000000-0000-0000-0000-00000000000b', 'db000000-0000-0000-0000-000000000005', 'pending');
insert into ctx select 'taps', id from public.library_items where slug = 'toe-taps';
insert into ctx select 'rolls', id from public.library_items where slug = 'sole-rolls';
-- today where the team plays, and this week's Monday
create temp table d as
  select public.team_today((select v from ctx where k = 'team')) as today,
         date_trunc('week', public.team_today((select v from ctx where k = 'team'))::timestamp)::date as monday,
         date_trunc('month', public.team_today((select v from ctx where k = 'team'))::timestamp)::date as first;
grant all on d to authenticated;

-- ---------- weeks are Monday to Sunday, months are calendar months ----------
select is((select starts_on || '/' || ends_on || '/' || prev_starts_on || '/' || prev_ends_on from public.training_period('week', '2026-12-16')), '2026-12-14/2026-12-20/2026-12-07/2026-12-13', 'a Wednesday is in the week from its Monday to its Sunday');
select is((select starts_on || '/' || ends_on from public.training_period('week', '2026-12-14')), '2026-12-14/2026-12-20', 'a Monday starts its week');
select is((select starts_on || '/' || ends_on from public.training_period('week', '2026-12-20')), '2026-12-14/2026-12-20', 'a Sunday ends it');
select is((select starts_on || '/' || ends_on from public.training_period('week', '2027-01-01')), '2026-12-28/2027-01-03', 'a week runs across the new year');
select is((select starts_on || '/' || ends_on || '/' || prev_starts_on || '/' || prev_ends_on from public.training_period('month', '2027-03-31')), '2027-03-01/2027-03-31/2027-02-01/2027-02-28', 'a month is the calendar month, the one before it whole');
select is((select starts_on || '/' || prev_starts_on from public.training_period('month', '2027-01-01')), '2027-01-01/2026-12-01', 'January follows December');

-- ---------- history: attempts in January, an old Done with no attempt in March ----------
-- the week of Monday 5 January 2026: A and B three attempts each; E (no longer on the roster) wins
-- the week of the 19th
insert into public.home_drill_attempts (player_id, item_id, level, kind, reps, done_on)
select p, (select v from ctx where k = 'taps'), 1, 'reps', 5, '2026-01-06'
  from unnest(array['eb000000-0000-0000-0000-00000000000a', 'eb000000-0000-0000-0000-00000000000b']::uuid[]) p, generate_series(1, 3);
insert into public.home_drill_attempts (player_id, item_id, level, kind, reps, done_on)
select 'eb000000-0000-0000-0000-00000000000e', (select v from ctx where k = 'taps'), 1, 'reps', 5, '2026-01-20' from generate_series(1, 2);
-- B: 97 more in February, 100 in all
insert into public.home_drill_attempts (player_id, item_id, level, kind, reps, done_on, created_at)
select 'eb000000-0000-0000-0000-00000000000b', (select v from ctx where k = 'taps'), 1, 'reps', 5, '2026-02-10', timestamptz '2026-02-10 12:00+00' + n * interval '1 minute' from generate_series(1, 97) n;
-- C: a Done from before attempts existed
insert into public.home_drill_completions (player_id, item_id, level, mode) values ('eb000000-0000-0000-0000-00000000000c', (select v from ctx where k = 'taps'), 1, 'parent');
update public.home_drill_completions set done_on = '2026-03-03' where player_id = 'eb000000-0000-0000-0000-00000000000c';
-- A: twenty attempts on the last day of the week before this one
insert into public.home_drill_attempts (player_id, item_id, level, kind, reps, done_on)
select 'eb000000-0000-0000-0000-00000000000a', (select v from ctx where k = 'taps'), 1, 'reps', 5, (select monday - 1 from d) from generate_series(1, 20);

select is((select count(*)::int from public.training_points((select v from ctx where k = 'team'))), 126, 'every attempt is a point, and so is an old Done with no attempt');

-- ---------- today: repeats count, one run is saved once ----------
select pg_temp.login('db000000-0000-0000-0000-000000000003');
insert into ctx select 'a1', public.record_drill_attempt('eb000000-0000-0000-0000-00000000000a', (select v from ctx where k = 'taps'), 1, 10, null, 'parent', 'c0000000-0000-0000-0000-000000000001');
select is(public.record_drill_attempt('eb000000-0000-0000-0000-00000000000a', (select v from ctx where k = 'taps'), 1, 10, null, 'parent', 'c0000000-0000-0000-0000-000000000001'), (select v from ctx where k = 'a1'), 'the same run sent twice answers with the attempt already saved');
select lives_ok($$select public.record_drill_attempt('eb000000-0000-0000-0000-00000000000a', (select v from ctx where k = 'taps'), 1, 10, null, 'parent', 'c0000000-0000-0000-0000-000000000002')$$, 'the same drill again straight away is a new run');
select pg_temp.logout();
select is((select count(*)::int from public.home_drill_attempts where player_id = 'eb000000-0000-0000-0000-00000000000a' and done_on = (select today from d)), 2, 'two runs, two attempts: the double submission added nothing');
select is((select count(*)::int from public.training_points((select v from ctx where k = 'team')) where player_id = 'eb000000-0000-0000-0000-00000000000a' and done_on = (select today from d)), 2, 'and two points: the Done they made is not counted on top');
select pg_temp.login('db000000-0000-0000-0000-000000000004');
insert into ctx select 'b1', public.record_drill_attempt('eb000000-0000-0000-0000-00000000000b', (select v from ctx where k = 'rolls'), 1, 4, null);
select pg_temp.logout();

-- ---------- the leaderboard ----------
select pg_temp.login('db000000-0000-0000-0000-000000000003');
insert into board select 'week', public.team_training_leaderboard((select v from ctx where k = 'team'), 'week');
insert into board select 'month', public.team_training_leaderboard((select v from ctx where k = 'team'), 'month');
select pg_temp.logout();
select is((select (j ->> 'today') || '/' || (j ->> 'starts_on') || '/' || (j ->> 'ends_on') from board where k = 'week'), (select today || '/' || monday || '/' || (monday + 6) from d), 'the week is the team''s, worked out on the server');
select is((select jsonb_array_length(j -> 'rows') from board where k = 'week'), 4, 'everyone on the roster is listed, and nobody who has left it');
select is((select pg_temp.lb(j, 'eb000000-0000-0000-0000-00000000000a', 'drills') || '/' || pg_temp.lb(j, 'eb000000-0000-0000-0000-00000000000a', 'rank') from board where k = 'week'), '2/1', 'A leads this week with two');
select is((select pg_temp.lb(j, 'eb000000-0000-0000-0000-00000000000b', 'drills') || '/' || pg_temp.lb(j, 'eb000000-0000-0000-0000-00000000000b', 'rank') from board where k = 'week'), '1/2', 'B is second with one');
select is((select pg_temp.lb(j, 'eb000000-0000-0000-0000-00000000000c', 'drills') || '/' || pg_temp.lb(j, 'eb000000-0000-0000-0000-00000000000c', 'rank') || '/' || pg_temp.lb(j, 'eb000000-0000-0000-0000-00000000000d', 'rank') from board where k = 'week'), '0/3/3', 'players with no drills are listed, level on zero');
select is((select j #>> '{rows,0,player_id}' from board where k = 'week'), 'eb000000-0000-0000-0000-00000000000a', 'most drills first');
select is((select pg_temp.lb(j, 'eb000000-0000-0000-0000-00000000000a', 'mine') || '/' || pg_temp.lb(j, 'eb000000-0000-0000-0000-00000000000b', 'mine') from board where k = 'week'), 'true/false', 'a parent''s own child is marked');
select is((select array_agg(x order by x) from board, jsonb_object_keys(j #> '{rows,0}') x where k = 'week'), array['drills', 'mine', 'name', 'player_id', 'rank', 'streak'], 'a row carries what the table shows and nothing else');
select is((select pg_temp.lb(j, 'eb000000-0000-0000-0000-00000000000a', 'streak') from board where k = 'week'), (select current_streak::text from public.training_streak_counts('eb000000-0000-0000-0000-00000000000a')), 'with the streak');
select is((select (j #>> '{previous,starts_on}') || '/' || (j #>> '{previous,ends_on}') || '/' || (j #>> '{previous,champions,0,name}') || '/' || (j #>> '{previous,champions,0,drills}') || '/' || jsonb_array_length(j #> '{previous,champions}') from board where k = 'week'), (select (monday - 7) || '/' || (monday - 1) || '/Kid A/20/1' from d), 'last week''s champion is on top, with the count');
select is((select pg_temp.lb(j, 'eb000000-0000-0000-0000-00000000000a', 'drills')::int from board where k = 'month'), (select 2 + case when monday - 1 >= first then 20 else 0 end from d), 'the month counts every day of the calendar month so far');
select is((select (j ->> 'starts_on') || '/' || (j #>> '{previous,ends_on}') from board where k = 'month'), (select first || '/' || (first - 1) from d), 'from its first day; the month before ends the day before');

-- ---------- champions ----------
select is((select string_agg(p.first_name, ',' order by p.first_name) from public.player_achievements pa join public.players p on p.id = pa.player_id where pa.achievement_key = 'weekly_training_champion' and pa.source_key = 'week:2026-01-05'), 'Kid A,Kid B', 'everyone tied for first is a champion');
select is((select string_agg(p.first_name, ',' order by p.first_name) from public.player_achievements pa join public.players p on p.id = pa.player_id where pa.achievement_key = 'monthly_training_champion' and pa.source_key = 'month:2026-01'), 'Kid A,Kid B', 'of the month too');
select is((select earned_on::text from public.player_achievements where player_id = 'eb000000-0000-0000-0000-00000000000a' and source_key = 'week:2026-01-05') || '/' || (select earned_on::text from public.player_achievements where player_id = 'eb000000-0000-0000-0000-00000000000a' and source_key = 'month:2026-01'), '2026-01-11/2026-01-31', 'earned on the last day of the period');
select is((select count(*)::int from public.player_achievements pa join public.players p on p.id = pa.player_id where p.team_id = (select v from ctx where k = 'team') and pa.source_key in ('week:2026-01-12', 'month:2026-04')), 0, 'a period nobody did a drill in has no champion');
select is((select p.first_name from public.player_achievements pa join public.players p on p.id = pa.player_id where pa.source_key = 'week:2026-03-02'), 'Kid C', 'one old Done wins a week nobody else trained in');
select is(pg_temp.held('eb000000-0000-0000-0000-00000000000e', 'weekly_training_champion'), 1, 'a player who has left the roster keeps their championship');
select is((select count(*)::int from public.player_achievements pa join public.players p on p.id = pa.player_id, d where p.team_id = (select v from ctx where k = 'team') and pa.source_key in ('week:' || to_char(d.monday, 'YYYY-MM-DD'), 'month:' || to_char(d.first, 'YYYY-MM'))), 0, 'the week and the month in progress are never awarded');
select is(pg_temp.held('eb000000-0000-0000-0000-00000000000a', 'weekly_training_champion'), 2, 'a badge won twice is held twice');

-- ---------- training badges ----------
select is((select earned_on::text from public.player_achievements where player_id = 'eb000000-0000-0000-0000-00000000000c' and achievement_key = 'getting_started'), '2026-03-03', 'Getting Started is the day of the first counted drill');
select is(pg_temp.held('eb000000-0000-0000-0000-00000000000d', 'getting_started'), 0, 'and not for a player with none');
select is((select earned_on::text from public.player_achievements where player_id = 'eb000000-0000-0000-0000-00000000000b' and achievement_key = 'century_club'), '2026-02-10', 'Century Club is the day of the hundredth');
select is(pg_temp.held('eb000000-0000-0000-0000-00000000000a', 'century_club'), 0, 'not before a hundred');
-- two of B's attempts are deleted: 99 counted (101 with today's, less two)
delete from public.home_drill_attempts where id in (select id from public.home_drill_attempts where player_id = 'eb000000-0000-0000-0000-00000000000b' and done_on = '2026-02-10' limit 2);
select public.sync_team_achievements((select v from ctx where k = 'team'));
select is(pg_temp.held('eb000000-0000-0000-0000-00000000000b', 'century_club'), 0, 'deleted attempts do not count: Century Club goes when the count falls to 99');
select pg_temp.login('db000000-0000-0000-0000-000000000004');
select public.record_drill_attempt('eb000000-0000-0000-0000-00000000000b', (select v from ctx where k = 'rolls'), 1, 6, null);
select is((select times || '/' || (last_earned_on = (select today from d)) from public.player_trophies('eb000000-0000-0000-0000-00000000000b') where achievement_key = 'century_club'), '1/true', 'and comes back with the hundredth, on its day');
select pg_temp.logout();

-- ---------- streak badges stay once earned ----------
-- D: a streak of five carried to the day before yesterday, then a Done on each of the two days since
insert into public.home_drill_completions (player_id, item_id, level, mode) values ('eb000000-0000-0000-0000-00000000000d', (select v from ctx where k = 'taps'), 1, 'parent');
update public.home_drill_completions set done_on = (select today - 2 from d) where player_id = 'eb000000-0000-0000-0000-00000000000d';
insert into public.home_drill_completions (player_id, item_id, level, mode) values ('eb000000-0000-0000-0000-00000000000d', (select v from ctx where k = 'taps'), 1, 'parent');
update public.home_drill_completions set done_on = (select today - 1 from d) where player_id = 'eb000000-0000-0000-0000-00000000000d' and done_on = (select today from d);
insert into public.player_training (player_id, longest_streak, carried_streak, carried_from) values ('eb000000-0000-0000-0000-00000000000d', 5, 5, (select today - 2 from d));
-- C: a longest streak of 30 on record, with no days to show when
insert into public.player_training (player_id, longest_streak) values ('eb000000-0000-0000-0000-00000000000c', 30);
select public.sync_team_achievements((select v from ctx where k = 'team'));
select is((select earned_on from public.player_achievements where player_id = 'eb000000-0000-0000-0000-00000000000d' and achievement_key = 'on_fire'), (select today - 1 from d), 'On Fire is the day the streak reached seven');
select is(pg_temp.held('eb000000-0000-0000-0000-00000000000d', 'unstoppable'), 0, 'seven days is not Unstoppable');
select is((select string_agg(achievement_key || ':' || (earned_on = (select today from d)), ',' order by achievement_key) from public.player_achievements where player_id = 'eb000000-0000-0000-0000-00000000000c' and achievement_key in ('on_fire', 'unstoppable')), 'on_fire:true,unstoppable:true', 'a streak on record with no day to show is dated the day it is awarded');
delete from public.player_training where player_id in ('eb000000-0000-0000-0000-00000000000c', 'eb000000-0000-0000-0000-00000000000d');
delete from public.home_drill_completions where player_id = 'eb000000-0000-0000-0000-00000000000d';
select public.sync_team_achievements((select v from ctx where k = 'team'));
select is(pg_temp.held('eb000000-0000-0000-0000-00000000000d', 'on_fire') + pg_temp.held('eb000000-0000-0000-0000-00000000000c', 'unstoppable'), 2, 'the streak badges stay after the streak is gone');
select is(pg_temp.held('eb000000-0000-0000-0000-00000000000d', 'getting_started'), 0, 'while a badge that is not permanent goes with its records');

-- ---------- game badges ----------
-- a finished game, 3-0: A scored all three from B; A and B in the lineup, C in it but marked
-- unavailable, D with time on the clock
insert into public.games (id, team_id, season_id, opponent, game_date, status)
values ('ab000000-0000-0000-0000-000000000001', (select v from ctx where k = 'team'), (select id from public.seasons where team_id = (select v from ctx where k = 'team') and is_current), 'Shut Out', '2026-04-04', 'done'),
       ('ab000000-0000-0000-0000-000000000002', (select v from ctx where k = 'team'), (select id from public.seasons where team_id = (select v from ctx where k = 'team') and is_current), 'Still Playing', '2026-04-11', 'live'),
       ('ab000000-0000-0000-0000-000000000003', (select v from ctx where k = 'team'), (select id from public.seasons where team_id = (select v from ctx where k = 'team') and is_current), 'Next Week', '2026-04-18', 'upcoming');
insert into public.lineups (id, team_id, game_id, period_index, formation_name)
values ('ac000000-0000-0000-0000-000000000001', (select v from ctx where k = 'team'), 'ab000000-0000-0000-0000-000000000001', 0, '1-1'),
       ('ac000000-0000-0000-0000-000000000002', (select v from ctx where k = 'team'), 'ab000000-0000-0000-0000-000000000002', 0, '1-1');
insert into public.lineup_slots (lineup_id, slot_index, position_role, position_code, player_id)
values ('ac000000-0000-0000-0000-000000000001', 0, 'ST', 'ST', 'eb000000-0000-0000-0000-00000000000a'),
       ('ac000000-0000-0000-0000-000000000001', 1, 'DEF', 'SW', 'eb000000-0000-0000-0000-00000000000b'),
       ('ac000000-0000-0000-0000-000000000001', 2, 'GK', 'GK', 'eb000000-0000-0000-0000-00000000000c'),
       ('ac000000-0000-0000-0000-000000000002', 0, 'ST', 'ST', 'eb000000-0000-0000-0000-00000000000a');
insert into public.game_players (game_id, player_id, name_snapshot, available) values ('ab000000-0000-0000-0000-000000000001', 'eb000000-0000-0000-0000-00000000000c', 'Kid C', false);
insert into public.stints (game_id, player_id, period_index, slot_index, position_role, position_code, clock_start, clock_end)
values ('ab000000-0000-0000-0000-000000000001', 'eb000000-0000-0000-0000-00000000000d', 0, 2, 'GK', 'GK', 0, 600);
insert into public.score_events (id, game_id, side, period_index, event_type, points, scorer_player_id, assist_player_id, occurred_at)
values ('ad000000-0000-0000-0000-000000000001', 'ab000000-0000-0000-0000-000000000001', 'us', 0, 'goal', 1, 'eb000000-0000-0000-0000-00000000000a', 'eb000000-0000-0000-0000-00000000000b', '2026-04-04 10:01+00'),
       ('ad000000-0000-0000-0000-000000000002', 'ab000000-0000-0000-0000-000000000001', 'us', 0, 'goal', 1, 'eb000000-0000-0000-0000-00000000000a', 'eb000000-0000-0000-0000-00000000000b', '2026-04-04 10:02+00'),
       ('ad000000-0000-0000-0000-000000000003', 'ab000000-0000-0000-0000-000000000001', 'us', 0, 'goal', 1, 'eb000000-0000-0000-0000-00000000000a', 'eb000000-0000-0000-0000-00000000000b', '2026-04-04 10:03+00');
select pg_temp.login('db000000-0000-0000-0000-000000000001');
select is((select string_agg(achievement_key || ':' || times, ',' order by achievement_key) from public.player_trophies('eb000000-0000-0000-0000-00000000000a') where achievement_key in ('first_goal', 'goal', 'hat_trick')), 'first_goal:1,goal:3,hat_trick:1', 'three goals in a first game: First Goal, three Goals and a Hat Trick');
select is((select string_agg(achievement_key || ':' || times, ',' order by achievement_key) from public.player_trophies('eb000000-0000-0000-0000-00000000000b') where achievement_key in ('first_assist', 'assist', 'playmaker', 'goal')), 'assist:3,first_assist:1,playmaker:1', 'three assists: First Assist, three Assists and Playmaker, and no Goal');
select pg_temp.logout();
select is((select string_agg(p.first_name, ',' order by p.first_name) from public.player_achievements pa join public.players p on p.id = pa.player_id where pa.achievement_key = 'clean_sheet' and pa.game_id = 'ab000000-0000-0000-0000-000000000001'), 'Kid A,Kid B,Kid D', 'Clean Sheet for everyone who played: in the lineup or on the clock, not a player marked unavailable');
select is((select count(*)::int from public.player_achievements where achievement_key = 'clean_sheet' and game_id = 'ab000000-0000-0000-0000-000000000002'), 0, 'a game still being played is no Clean Sheet');
select is((select earned_on::text || '/' || (game_id = 'ab000000-0000-0000-0000-000000000001') from public.player_achievements where player_id = 'eb000000-0000-0000-0000-00000000000a' and achievement_key = 'first_goal'), '2026-04-04/true', 'a game badge carries the game and its date');
-- an earlier goal turns up: First Goal moves to it
insert into public.games (id, team_id, season_id, opponent, game_date, status)
values ('ab000000-0000-0000-0000-000000000004', (select v from ctx where k = 'team'), (select id from public.seasons where team_id = (select v from ctx where k = 'team') and is_current), 'Earlier', '2026-03-28', 'done');
insert into public.score_events (id, game_id, side, period_index, event_type, points, scorer_player_id)
values ('ad000000-0000-0000-0000-000000000004', 'ab000000-0000-0000-0000-000000000004', 'us', 0, 'goal', 1, 'eb000000-0000-0000-0000-00000000000a'),
       ('ad000000-0000-0000-0000-000000000005', 'ab000000-0000-0000-0000-000000000004', 'us', 0, 'goal', 1, null);
select public.sync_team_achievements((select v from ctx where k = 'team'));
select is((select earned_on::text from public.player_achievements where player_id = 'eb000000-0000-0000-0000-00000000000a' and achievement_key = 'first_goal') || '/' || pg_temp.held('eb000000-0000-0000-0000-00000000000a', 'first_goal') || '/' || pg_temp.held('eb000000-0000-0000-0000-00000000000a', 'goal'), '2026-03-28/1/4', 'First Goal is held once and follows the earliest goal; a goal with no scorer is nobody''s');
select is((select count(*)::int from public.player_achievements where achievement_key = 'clean_sheet' and game_id = 'ab000000-0000-0000-0000-000000000004'), 0, 'a finished game with nobody recorded as playing gives no Clean Sheet');

-- ---------- a corrected score takes its badges with it ----------
update public.score_events set scorer_player_id = null where id = 'ad000000-0000-0000-0000-000000000003';
select public.sync_team_achievements((select v from ctx where k = 'team'));
select is(pg_temp.held('eb000000-0000-0000-0000-00000000000a', 'goal') || '/' || pg_temp.held('eb000000-0000-0000-0000-00000000000a', 'hat_trick') || '/' || pg_temp.held('eb000000-0000-0000-0000-00000000000b', 'assist'), '3/0/3', 'a goal taken from a scorer takes its Goal and the Hat Trick; the assist stands');
delete from public.score_events where id = 'ad000000-0000-0000-0000-000000000002';
select public.sync_team_achievements((select v from ctx where k = 'team'));
select is(pg_temp.held('eb000000-0000-0000-0000-00000000000b', 'assist') || '/' || pg_temp.held('eb000000-0000-0000-0000-00000000000b', 'playmaker') || '/' || pg_temp.held('eb000000-0000-0000-0000-00000000000b', 'first_assist'), '2/0/1', 'a deleted goal takes its Assist and Playmaker; First Assist stays with the assists left');
insert into public.score_events (id, game_id, side, period_index, event_type, points) values ('ad000000-0000-0000-0000-000000000006', 'ab000000-0000-0000-0000-000000000001', 'them', 0, 'goal', 1);
select public.sync_team_achievements((select v from ctx where k = 'team'));
select is((select count(*)::int from public.player_achievements where achievement_key = 'clean_sheet' and game_id = 'ab000000-0000-0000-0000-000000000001'), 0, 'an opponent goal added later takes the Clean Sheets');
delete from public.score_events where id = 'ad000000-0000-0000-0000-000000000006';

-- ---------- coach awards ----------
select pg_temp.login('db000000-0000-0000-0000-000000000003');
select throws_ok($$select public.award_game_achievement('ab000000-0000-0000-0000-000000000001', 'eb000000-0000-0000-0000-00000000000a', 'golden_glove')$$, '42501', null, 'a parent cannot give an award');
select throws_ok($$select public.revoke_game_achievement('ab000000-0000-0000-0000-000000000001', 'eb000000-0000-0000-0000-00000000000a', 'golden_glove')$$, '42501', null, 'or take one back');
select pg_temp.login('db000000-0000-0000-0000-000000000001');
select lives_ok($$select public.award_game_achievement('ab000000-0000-0000-0000-000000000001', 'eb000000-0000-0000-0000-00000000000a', 'golden_glove')$$, 'a coach gives Golden Glove for a game');
select lives_ok($$select public.award_game_achievement('ab000000-0000-0000-0000-000000000001', 'eb000000-0000-0000-0000-00000000000a', 'golden_glove')$$, 'giving it again changes nothing');
select is((select times || '/' || last_earned_on from public.player_trophies('eb000000-0000-0000-0000-00000000000a') where achievement_key = 'golden_glove'), '1/2026-04-04', 'once per game, dated the game');
select is((select awarded_by from public.player_achievements where player_id = 'eb000000-0000-0000-0000-00000000000a' and achievement_key = 'golden_glove'), 'db000000-0000-0000-0000-000000000001', 'with who gave it');
select lives_ok($$select public.award_game_achievement('ab000000-0000-0000-0000-000000000002', 'eb000000-0000-0000-0000-00000000000a', 'golden_glove')$$, 'the same award in another game');
select is((select times from public.player_trophies('eb000000-0000-0000-0000-00000000000a') where achievement_key = 'golden_glove'), 2, 'is the same badge, held twice');
select throws_ok($$select public.award_game_achievement('ab000000-0000-0000-0000-000000000003', 'eb000000-0000-0000-0000-00000000000a', 'the_wall')$$, 'P0005', null, 'not for a game that has not started');
select throws_ok($$select public.award_game_achievement('ab000000-0000-0000-0000-000000000001', 'eb000000-0000-0000-0000-00000000000a', 'hat_trick')$$, '22023', null, 'not a badge that is earned');
select throws_ok($$select public.award_game_achievement('ab000000-0000-0000-0000-000000000001', 'eb000000-0000-0000-0000-0000000000f1', 'the_wall')$$, '22023', null, 'not a player of another team');
select throws_ok($$insert into public.player_achievements (player_id, achievement_key, earned_on) values ('eb000000-0000-0000-0000-00000000000a', 'unstoppable', current_date)$$, '42501', null, 'and nobody writes a badge directly');
select pg_temp.login('db000000-0000-0000-0000-000000000002');
select lives_ok($$select public.award_game_achievement('ab000000-0000-0000-0000-000000000001', 'eb000000-0000-0000-0000-00000000000b', 'the_wall')$$, 'an assistant coach gives The Wall');
select lives_ok($$select public.revoke_game_achievement('ab000000-0000-0000-0000-000000000002', 'eb000000-0000-0000-0000-00000000000a', 'golden_glove')$$, 'and takes back an award given by mistake');
select lives_ok($$select public.revoke_game_achievement('ab000000-0000-0000-0000-000000000001', 'eb000000-0000-0000-0000-00000000000a', 'goal')$$, 'taking back a badge that is earned does nothing');
select pg_temp.logout();
select is(pg_temp.held('eb000000-0000-0000-0000-00000000000a', 'golden_glove') || '/' || pg_temp.held('eb000000-0000-0000-0000-00000000000b', 'the_wall') || '/' || pg_temp.held('eb000000-0000-0000-0000-00000000000a', 'goal'), '1/1/2', 'one Golden Glove left, The Wall given, the goals untouched');
select public.sync_team_achievements((select v from ctx where k = 'team'));
select is(pg_temp.held('eb000000-0000-0000-0000-00000000000a', 'golden_glove') + pg_temp.held('eb000000-0000-0000-0000-00000000000b', 'the_wall'), 2, 'a sync leaves coach awards alone');

-- ---------- the backfill twice ----------
delete from public.player_achievements pa using public.achievements a where a.key = pa.achievement_key and a.award_type = 'automatic' and pa.player_id in (select id from public.players where team_id = (select v from ctx where k = 'team'));
select ok((select sum(awards) from public.achievement_backfill_preview() where team = 'Leaders FC') > 0, 'the preview lists what a backfill would award');
select is((select awards || '/' || players from public.achievement_backfill_preview() where team = 'Leaders FC' and achievement = 'Goal'), '2/1', 'by team and badge');
select is((select count(*)::int from public.player_achievements pa join public.achievements a on a.key = pa.achievement_key where a.award_type = 'automatic' and pa.player_id in (select id from public.players where team_id = (select v from ctx where k = 'team'))), 0, 'and writes nothing');
select ok(public.achievement_backfill() > 0, 'the backfill awards them');
create temp table snap as select player_id, achievement_key, source_key, earned_on, game_id from public.player_achievements;
select is(public.achievement_backfill(), 0, 'run again, it adds nothing');
select is((select count(*)::int from (select player_id, achievement_key, source_key, earned_on, game_id from public.player_achievements except select * from snap) x) + (select count(*)::int from (select * from snap except select player_id, achievement_key, source_key, earned_on, game_id from public.player_achievements) y), 0, 'and changes nothing');
select is((select count(*)::int from public.achievement_backfill_preview() where team = 'Leaders FC'), 0, 'the preview is then empty');
select is((select count(*)::int from public.player_achievements where player_id in ('eb000000-0000-0000-0000-0000000000f1', 'eb000000-0000-0000-0000-0000000000f2')), 0, 'a basketball team gets no badges');

-- ---------- who sees what ----------
select pg_temp.login('db000000-0000-0000-0000-000000000003');
select throws_ok($$select public.player_trophies('eb000000-0000-0000-0000-00000000000b')$$, '42501', null, 'a parent cannot open another child''s trophies');
select is((select count(*)::int from public.player_achievements where player_id <> 'eb000000-0000-0000-0000-00000000000a'), 0, 'or read another child''s badges from the table');
select ok((select count(*)::int from public.player_achievements where player_id = 'eb000000-0000-0000-0000-00000000000a') > 0, 'they read their own child''s');
select is((select count(*)::int from public.home_drill_attempts where player_id <> 'eb000000-0000-0000-0000-00000000000a'), 0, 'the leaderboard opens no other child''s training records');
select is((select count(*)::int from public.achievements), 15, 'everyone signed in reads the fifteen badges');
select throws_ok($$select public.team_training_leaderboard((select v from ctx where k = 'other'), 'week')$$, '42501', null, 'a parent cannot open another team''s leaderboard');
select throws_ok($$select public.team_training_leaderboard((select v from ctx where k = 'team'), 'year')$$, '22023', null, 'the leaderboard is by week or by month');
select throws_ok($$select * from public.training_points((select v from ctx where k = 'team'))$$, '42501', null, 'the points behind it are not readable');
select throws_ok($$select public.sync_team_achievements((select v from ctx where k = 'team'))$$, '42501', null, 'and the sync is not callable');
select pg_temp.login('db000000-0000-0000-0000-000000000005');
select throws_ok($$select public.team_training_leaderboard((select v from ctx where k = 'team'), 'week')$$, '42501', null, 'a parent whose link is not confirmed has no leaderboard');
select throws_ok($$select public.player_trophies('eb000000-0000-0000-0000-00000000000b')$$, '42501', null, 'and no trophies');
select pg_temp.login('db000000-0000-0000-0000-000000000006');
select throws_ok($$select public.team_training_leaderboard((select v from ctx where k = 'team'), 'week')$$, '42501', null, 'another team''s coach cannot open the leaderboard');
select throws_ok($$select public.award_game_achievement('ab000000-0000-0000-0000-000000000001', 'eb000000-0000-0000-0000-00000000000a', 'the_wall')$$, '42501', null, 'or give an award in its games');
select is((select jsonb_array_length(public.team_training_leaderboard((select v from ctx where k = 'other'), 'week') -> 'rows')), 1, 'a coach with no child on the team opens their own team''s');
select pg_temp.login('db000000-0000-0000-0000-000000000002');
select is((select jsonb_array_length(public.team_training_leaderboard((select v from ctx where k = 'team'), 'month') -> 'rows')), 4, 'an assistant coach sees the leaderboard');
select ok((select count(*)::int from public.player_trophies('eb000000-0000-0000-0000-00000000000b')) > 0, 'and any of the team''s players'' trophies');
select pg_temp.login('db000000-0000-0000-0000-000000000008');
select throws_ok($$select public.team_training_leaderboard((select v from ctx where k = 'hoops'), 'week')$$, '42501', null, 'a basketball team has no leaderboard');
select throws_ok($$select public.player_trophies('eb000000-0000-0000-0000-0000000000f2')$$, '42501', null, 'and no trophies');
select pg_temp.logout();
select set_config('request.jwt.claims', '', true);
select set_config('role', 'anon', true);
select throws_ok($$select public.team_training_leaderboard((select v from ctx where k = 'team'), 'week')$$, '42501', null, 'signed out: no leaderboard');
select throws_ok($$select public.player_trophies('eb000000-0000-0000-0000-00000000000a')$$, '42501', null, 'and no trophies');
select pg_temp.logout();
select ok((select relrowsecurity from pg_class where oid = 'public.player_achievements'::regclass) and (select relrowsecurity from pg_class where oid = 'public.achievements'::regclass), 'row security is on');

-- ---------- the team's own timezone decides the day ----------
update public.teams set timezone = 'Pacific/Kiritimati' where id = (select v from ctx where k = 'team');
select pg_temp.login('db000000-0000-0000-0000-000000000001');
select is((select public.team_training_leaderboard((select v from ctx where k = 'team'), 'week') ->> 'today'), ((now() at time zone 'Pacific/Kiritimati')::date)::text, 'today is the day where the team plays');
select pg_temp.logout();

select * from finish();
rollback;
