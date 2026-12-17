-- Practice MVP (pgTAP, D149): the badge, who gives it and takes it back, once per player per
-- practice and any number of players, only from the start time on, never at a cancelled practice,
-- never to a player marked Out for that practice, the count in the cabinet, no leaderboard points,
-- and game awards kept to game badges.
begin;
create extension if not exists pgtap with schema extensions;
select plan(41);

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

-- 1 coach · 2 assistant · 3 parent of A (confirmed) · 6 coach of another soccer team · 7 platform admin · 8 coach of a basketball team
select pg_temp.mk_user('dc000000-0000-0000-0000-000000000001', 'coach-mvp@test.com');
select pg_temp.mk_user('dc000000-0000-0000-0000-000000000002', 'assistant-mvp@test.com');
select pg_temp.mk_user('dc000000-0000-0000-0000-000000000003', 'parent-a-mvp@test.com');
select pg_temp.mk_user('dc000000-0000-0000-0000-000000000006', 'coach-other-mvp@test.com');
select pg_temp.mk_user('dc000000-0000-0000-0000-000000000007', 'admin-mvp@test.com');
select pg_temp.mk_user('dc000000-0000-0000-0000-000000000008', 'coach-hoops-mvp@test.com');
update public.profiles set is_platform_admin = true where id = 'dc000000-0000-0000-0000-000000000007';
create temp table ctx (k text primary key, v uuid);
grant all on ctx to authenticated;
select pg_temp.login('dc000000-0000-0000-0000-000000000007');
insert into ctx select 'team', public.create_team('Grafters FC', 'soccer', 3, true, 1, '{}'::jsonb, '[{"formation_name":"1-1","slots":[{"position_role":"ST","position_code":"ST"},{"position_role":"DEF","position_code":"SW"},{"position_role":"GK","position_code":"GK"}]}]'::jsonb);
insert into ctx select 'other', public.create_team('Neighbours FC', 'soccer', 3, true, 1, '{}'::jsonb, '[{"formation_name":"1-1","slots":[{"position_role":"ST","position_code":"ST"},{"position_role":"DEF","position_code":"SW"},{"position_role":"GK","position_code":"GK"}]}]'::jsonb);
insert into ctx select 'hoops', public.create_team('Dunkers', 'soccer', 3, true, 1, '{}'::jsonb, '[{"formation_name":"1-1","slots":[{"position_role":"ST","position_code":"ST"},{"position_role":"DEF","position_code":"SW"},{"position_role":"GK","position_code":"GK"}]}]'::jsonb);
select public.admin_add_member((select v from ctx where k = 'team'), 'coach-mvp@test.com', 'coach');
select public.admin_add_member((select v from ctx where k = 'team'), 'assistant-mvp@test.com', 'assistant');
select public.admin_add_member((select v from ctx where k = 'team'), 'parent-a-mvp@test.com', 'parent');
select public.admin_add_member((select v from ctx where k = 'other'), 'coach-other-mvp@test.com', 'coach');
select public.admin_add_member((select v from ctx where k = 'hoops'), 'coach-hoops-mvp@test.com', 'coach');
select pg_temp.logout();
alter table public.teams disable trigger user;
update public.teams set sport = 'basketball' where id = (select v from ctx where k = 'hoops');
alter table public.teams enable trigger user;
-- A, B and C on the roster · E no longer on it · X on the other soccer team · H plays basketball
insert into public.players (id, team_id, first_name) values
  ('ec000000-0000-0000-0000-00000000000a', (select v from ctx where k = 'team'), 'Kid A'), ('ec000000-0000-0000-0000-00000000000b', (select v from ctx where k = 'team'), 'Kid B'), ('ec000000-0000-0000-0000-00000000000c', (select v from ctx where k = 'team'), 'Kid C'), ('ec000000-0000-0000-0000-00000000000e', (select v from ctx where k = 'team'), 'Kid E'),
  ('ec000000-0000-0000-0000-0000000000f1', (select v from ctx where k = 'other'), 'Kid X'), ('ec000000-0000-0000-0000-0000000000f2', (select v from ctx where k = 'hoops'), 'Kid H');
update public.players set archived_at = now() where id = 'ec000000-0000-0000-0000-00000000000e';
insert into public.player_guardians (player_id, user_id, status) values ('ec000000-0000-0000-0000-00000000000a', 'dc000000-0000-0000-0000-000000000003', 'approved');
-- P1 a week ago · P2 yesterday · PF tomorrow · PC yesterday, cancelled · PT today with no start time · PH the basketball team's
insert into public.practices (id, team_id, season_id, practice_date, start_time, status)
select v.id::uuid, t.id, (select s.id from public.seasons s where s.team_id = t.id and s.is_current), public.team_today(t.id) + v.d, v.st::time, v.status::public.practice_status
  from (values ('ac000000-0000-0000-0000-000000000001', 'team', -7, '17:00', 'scheduled'), ('ac000000-0000-0000-0000-000000000002', 'team', -1, '17:00', 'scheduled'), ('ac000000-0000-0000-0000-000000000003', 'team', 1, '17:00', 'scheduled'),
               ('ac000000-0000-0000-0000-000000000004', 'team', -1, '17:00', 'cancelled'), ('ac000000-0000-0000-0000-000000000005', 'team', 0, null, 'scheduled'), ('ac000000-0000-0000-0000-000000000006', 'hoops', -1, '17:00', 'scheduled')) v(id, k, d, st, status)
  join ctx on ctx.k = v.k join public.teams t on t.id = ctx.v;
insert into public.games (id, team_id, season_id, opponent, game_date, status)
select 'ac000000-0000-0000-0000-0000000000a1', (select v from ctx where k = 'team'), (select s.id from public.seasons s where s.team_id = (select v from ctx where k = 'team') and s.is_current), 'Foes', public.team_today((select v from ctx where k = 'team')) - 2, 'done';
-- C is marked Out for P1 only
insert into public.event_rsvps (team_id, practice_id, player_id, status, set_by_role) values ((select v from ctx where k = 'team'), 'ac000000-0000-0000-0000-000000000001', 'ec000000-0000-0000-0000-00000000000c', 'out', 'coach');

-- ---------- the badge ----------
select is((select category || '/' || award_type || '/' || repeatable || '/' || coalesce(sport::text, '') || '/' || image from public.achievements where key = 'practice_mvp'), 'practice/coach/true/soccer/practice-mvp.png', 'Practice MVP is a coach award for practices, repeatable, soccer');
select is((select count(*)::int from public.achievements where category = 'practice'), 1, 'and the only practice badge');

-- ---------- who gives it ----------
select pg_temp.login('dc000000-0000-0000-0000-000000000003');
select throws_ok($$select public.award_practice_achievement('ac000000-0000-0000-0000-000000000001', 'ec000000-0000-0000-0000-00000000000a', 'practice_mvp')$$, '42501', null, 'a parent cannot give Practice MVP');
select throws_ok($$select public.revoke_practice_achievement('ac000000-0000-0000-0000-000000000001', 'ec000000-0000-0000-0000-00000000000a', 'practice_mvp')$$, '42501', null, 'or take one back');
select pg_temp.login('dc000000-0000-0000-0000-000000000006');
select throws_ok($$select public.award_practice_achievement('ac000000-0000-0000-0000-000000000001', 'ec000000-0000-0000-0000-00000000000a', 'practice_mvp')$$, '42501', null, 'nor can the coach of another team');
select pg_temp.login('dc000000-0000-0000-0000-000000000001');
select lives_ok($$select public.award_practice_achievement('ac000000-0000-0000-0000-000000000001', 'ec000000-0000-0000-0000-00000000000a', 'practice_mvp')$$, 'a coach gives Practice MVP for a practice');
select lives_ok($$select public.award_practice_achievement('ac000000-0000-0000-0000-000000000001', 'ec000000-0000-0000-0000-00000000000a', 'practice_mvp')$$, 'giving it again changes nothing');
select pg_temp.logout();
select is((pg_temp.held('ec000000-0000-0000-0000-00000000000a', 'practice_mvp')), 1, 'one per player per practice');
select is((select source_key || '/' || (practice_id = 'ac000000-0000-0000-0000-000000000001') || '/' || (game_id is null) || '/' || (awarded_by = 'dc000000-0000-0000-0000-000000000001') || '/' || (earned_on = (select practice_date from public.practices where id = 'ac000000-0000-0000-0000-000000000001')) from public.player_achievements where player_id = 'ec000000-0000-0000-0000-00000000000a' and achievement_key = 'practice_mvp'), 'practice:' || 'ac000000-0000-0000-0000-000000000001' || '/true/true/true/true', 'it is tied to the practice, dated the practice''s day, and names the coach');
select pg_temp.login('dc000000-0000-0000-0000-000000000002');
select lives_ok($$select public.award_practice_achievement('ac000000-0000-0000-0000-000000000001', 'ec000000-0000-0000-0000-00000000000b', 'practice_mvp')$$, 'an assistant coach gives it to a second player at the same practice');
select lives_ok($$select public.award_practice_achievement('ac000000-0000-0000-0000-000000000002', 'ec000000-0000-0000-0000-00000000000a', 'practice_mvp')$$, 'and to the first player again at another practice');
select lives_ok($$select public.award_practice_achievement('ac000000-0000-0000-0000-000000000005', 'ec000000-0000-0000-0000-00000000000b', 'practice_mvp')$$, 'a practice today with no start time counts as started');
select pg_temp.logout();
select is((select count(*)::int from public.player_achievements where practice_id = 'ac000000-0000-0000-0000-000000000001'), 2, 'no limit on players per practice');
select is((pg_temp.held('ec000000-0000-0000-0000-00000000000a', 'practice_mvp')), 2, 'a count per player across practices');

-- ---------- when it cannot be given ----------
select pg_temp.login('dc000000-0000-0000-0000-000000000001');
select throws_ok($$select public.award_practice_achievement('ac000000-0000-0000-0000-000000000003', 'ec000000-0000-0000-0000-00000000000a', 'practice_mvp')$$, 'P0005', null, 'not for a practice that has not started');
select throws_ok($$select public.award_practice_achievement('ac000000-0000-0000-0000-000000000004', 'ec000000-0000-0000-0000-00000000000a', 'practice_mvp')$$, 'P0005', null, 'not for a cancelled practice');
select throws_ok($$select public.award_practice_achievement('ac000000-0000-0000-0000-000000000001', 'ec000000-0000-0000-0000-00000000000c', 'practice_mvp')$$, 'P0005', null, 'not to a player marked Out for that practice');
select lives_ok($$select public.award_practice_achievement('ac000000-0000-0000-0000-000000000002', 'ec000000-0000-0000-0000-00000000000c', 'practice_mvp')$$, 'the same player at a practice they were not out for');
select throws_ok($$select public.award_practice_achievement('ac000000-0000-0000-0000-000000000001', 'ec000000-0000-0000-0000-00000000000e', 'practice_mvp')$$, '22023', null, 'not to a player no longer on the roster');
select throws_ok($$select public.award_practice_achievement('ac000000-0000-0000-0000-000000000001', 'ec000000-0000-0000-0000-0000000000f1', 'practice_mvp')$$, '22023', null, 'not to a player of another team');
select throws_ok($$select public.award_practice_achievement('ac000000-0000-0000-0000-000000000001', 'ec000000-0000-0000-0000-00000000000a', 'golden_glove')$$, '22023', null, 'a game award cannot be given at a practice');
select throws_ok($$select public.award_practice_achievement('ac000000-0000-0000-0000-000000000001', 'ec000000-0000-0000-0000-00000000000a', 'goal')$$, '22023', null, 'nor a badge that is earned');
select throws_ok($$select public.award_game_achievement('ac000000-0000-0000-0000-0000000000a1', 'ec000000-0000-0000-0000-00000000000a', 'practice_mvp')$$, '22023', null, 'and Practice MVP cannot be given for a game');
select lives_ok($$select public.award_game_achievement('ac000000-0000-0000-0000-0000000000a1', 'ec000000-0000-0000-0000-00000000000a', 'the_wall')$$, 'a game award still can');
select throws_ok($$insert into public.player_achievements (player_id, achievement_key, source_key, earned_on, practice_id) values ('ec000000-0000-0000-0000-00000000000b', 'practice_mvp', 'practice:x', current_date, 'ac000000-0000-0000-0000-000000000002')$$, '42501', null, 'nobody writes an award row directly');
select pg_temp.login('dc000000-0000-0000-0000-000000000008');
select throws_ok($$select public.award_practice_achievement('ac000000-0000-0000-0000-000000000006', 'ec000000-0000-0000-0000-0000000000f2', 'practice_mvp')$$, '22023', null, 'a basketball team has no Practice MVP');
select pg_temp.logout();
select throws_ok($$insert into public.player_achievements (player_id, achievement_key, source_key, earned_on, practice_id, game_id) values ('ec000000-0000-0000-0000-00000000000b', 'practice_mvp', 'both', current_date, 'ac000000-0000-0000-0000-000000000002', 'ac000000-0000-0000-0000-0000000000a1')$$, '23514', null, 'an award belongs to a practice or a game, never both');

-- ---------- the cabinet, the sync and the leaderboard ----------
select pg_temp.login('dc000000-0000-0000-0000-000000000003');
select is((select times from public.player_trophies('ec000000-0000-0000-0000-00000000000a') where achievement_key = 'practice_mvp'), 2, 'the parent sees one badge with its count');
select is((select count(*)::int from public.player_achievements where achievement_key = 'practice_mvp'), 2, 'and only their own child''s rows');
select pg_temp.login('dc000000-0000-0000-0000-000000000001');
select is((select count(*)::int from public.player_achievements where achievement_key = 'practice_mvp'), 5, 'a coach reads every one on the team (the picker''s counts)');
select is((select (r ->> 'drills') from jsonb_array_elements(public.team_training_leaderboard((select v from ctx where k = 'team'), 'week') -> 'rows') r where r ->> 'player_id' = 'ec000000-0000-0000-0000-00000000000a'), '0', 'it adds no leaderboard points');
select pg_temp.logout();
select is((pg_temp.held('ec000000-0000-0000-0000-00000000000a', 'practice_mvp')), 2, 'and reading the cabinet and the leaderboard (the sync) left the coach awards alone');

-- ---------- taking it back, and what happens around it ----------
select pg_temp.login('dc000000-0000-0000-0000-000000000002');
select lives_ok($$select public.revoke_practice_achievement('ac000000-0000-0000-0000-000000000002', 'ec000000-0000-0000-0000-00000000000a', 'practice_mvp')$$, 'an assistant coach takes one back');
select lives_ok($$select public.revoke_practice_achievement('ac000000-0000-0000-0000-000000000002', 'ec000000-0000-0000-0000-00000000000a', 'practice_mvp')$$, 'taking it back twice changes nothing');
select lives_ok($$select public.revoke_practice_achievement('ac000000-0000-0000-0000-000000000001', 'ec000000-0000-0000-0000-00000000000a', 'goal')$$, 'taking back a badge that is earned does nothing');
select pg_temp.logout();
select is((pg_temp.held('ec000000-0000-0000-0000-00000000000a', 'practice_mvp')), 1, 'the other practice''s award stays');
-- B is marked Out for P1 after the award, and the practice where C holds one is cancelled
insert into public.event_rsvps (team_id, practice_id, player_id, status, set_by_role) values ((select v from ctx where k = 'team'), 'ac000000-0000-0000-0000-000000000001', 'ec000000-0000-0000-0000-00000000000b', 'out', 'coach');
update public.practices set status = 'cancelled' where id = 'ac000000-0000-0000-0000-000000000002';
select is((pg_temp.held('ec000000-0000-0000-0000-00000000000b', 'practice_mvp') + pg_temp.held('ec000000-0000-0000-0000-00000000000c', 'practice_mvp')), 3, 'an award already given stays when the player is marked Out or the practice is cancelled');
select pg_temp.login('dc000000-0000-0000-0000-000000000001');
select lives_ok($$select public.revoke_practice_achievement('ac000000-0000-0000-0000-000000000001', 'ec000000-0000-0000-0000-00000000000b', 'practice_mvp')$$, 'and can still be taken back from a player now marked Out');
select lives_ok($$select public.revoke_practice_achievement('ac000000-0000-0000-0000-000000000002', 'ec000000-0000-0000-0000-00000000000c', 'practice_mvp')$$, 'or at a practice now cancelled');
select pg_temp.logout();
select is((pg_temp.held('ec000000-0000-0000-0000-00000000000b', 'practice_mvp') + pg_temp.held('ec000000-0000-0000-0000-00000000000c', 'practice_mvp')), 1, 'both are gone');
delete from public.players where id = 'ec000000-0000-0000-0000-00000000000a';
select is((select count(*)::int from public.player_achievements where player_id = 'ec000000-0000-0000-0000-00000000000a'), 0, 'deleting a player takes their awards');

select * from finish();
rollback;
