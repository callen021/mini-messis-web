-- =====================================================================================================
-- Roll back Practice MVP (D149): undoes 20261216000100_practice_mvp.sql and nothing else.
--
-- Run in the Supabase dashboard: SQL Editor -> New query -> paste -> Run (as `postgres`).
-- Put the app back first (revert the commit on main and let it deploy), then run this: the D149 app
-- calls functions this script removes.
--
-- What it does, in ONE transaction:
--   1. Drops the two practice award functions.
--   2. Deletes every Practice MVP given (coaches gave them by hand; nothing can work them out
--      again), the badge itself, and `player_achievements.practice_id`.
--   3. Puts the badge categories back to game, training and championship.
--   4. Forgets the migration, so `npm run db:push` would apply it again later.
--
-- What it leaves: `award_game_achievement` keeps its "game badges only" check, which is harmless
-- once Practice MVP is gone. Every other badge, practice, reply and player is untouched.
-- Safe to run twice.
-- =====================================================================================================
begin;

drop function if exists public.revoke_practice_achievement(uuid, uuid, text);
drop function if exists public.award_practice_achievement(uuid, uuid, text);

delete from public.player_achievements where achievement_key = 'practice_mvp';
delete from public.achievements where key = 'practice_mvp';

alter table public.player_achievements drop constraint if exists player_achievements_one_event;
drop index if exists public.player_achievements_practice_idx;
alter table public.player_achievements drop column if exists practice_id;

alter table public.achievements drop constraint if exists achievements_category_check;
alter table public.achievements add constraint achievements_category_check
  check (category in ('game', 'training', 'championship'));

delete from supabase_migrations.schema_migrations where version = '20261216000100';

notify pgrst, 'reload schema';
commit;
