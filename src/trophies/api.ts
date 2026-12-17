import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { type Tables } from '@/lib/database.types';
import { dbError } from '@/lib/errors';
import { supabase } from '@/lib/supabase';
import { type SportKey } from '@/sports/types';

/** A badge a player can earn (D144). */
export type Achievement = Tables<'achievements'>;

/** A badge a player holds: how many times, and when. */
export interface Trophy {
  key: string;
  times: number;
  firstEarnedOn: string;
  lastEarnedOn: string;
}

/** The sports that have badges; the others see no Trophy Cabinet and no leaderboard. */
export const TROPHY_SPORTS: readonly string[] = ['soccer'];

export const trophyKeys = {
  definitions: (sport: SportKey) => ['trophies', 'definitions', sport] as const,
  player: (playerId: string) => ['trophies', 'player', playerId] as const,
  game: (gameId: string) => ['trophies', 'game', gameId] as const,
  practice: (practiceId: string) => ['trophies', 'practice', practiceId] as const,
  /** How many of one award each player holds (the practice picker, D149). */
  counts: (teamId: string, key: string) => ['trophies', 'counts', teamId, key] as const,
};

const base = import.meta.env.BASE_URL;
/** The 128px thumbnail of a badge (cabinet and collection). */
export const badgeThumb = (a: Pick<Achievement, 'image'>): string => `${base}badges/small/${a.image}`;
/** The 512px image of a badge (its detail view). */
export const badgeImage = (a: Pick<Achievement, 'image'>): string => `${base}badges/${a.image}`;

/** The sport's badges in their cabinet order. They change only by migration. */
export function useAchievements(sport: SportKey) {
  return useQuery({
    queryKey: trophyKeys.definitions(sport),
    queryFn: async (): Promise<Achievement[]> => {
      const { data, error } = await supabase
        .from('achievements')
        .select('*')
        .eq('sport', sport)
        .order('sort_order');
      if (error) throw dbError(error);
      return data;
    },
    staleTime: 60 * 60_000,
  });
}

/**
 * The badges one player holds. Reading them also brings the team's automatic badges up to date
 * with its records, so a goal corrected after a game or a week that has ended shows here.
 */
export function useTrophies(playerId: string, enabled = true) {
  return useQuery({
    queryKey: trophyKeys.player(playerId),
    enabled,
    queryFn: async (): Promise<Trophy[]> => {
      const { data, error } = await supabase.rpc('player_trophies', { p_player_id: playerId });
      if (error) throw dbError(error);
      return data.map((r) => ({
        key: r.achievement_key,
        times: r.times,
        firstEarnedOn: r.first_earned_on,
        lastEarnedOn: r.last_earned_on,
      }));
    },
  });
}

/** Earned badges, the most recently earned first; ties in the cabinet's own order. */
export function recentTrophies(
  trophies: readonly Trophy[],
  achievements: readonly Achievement[],
  limit: number,
): { achievement: Achievement; trophy: Trophy }[] {
  const order = new Map(achievements.map((a, i) => [a.key, i]));
  return trophies
    .flatMap((t) => {
      const achievement = achievements.find((a) => a.key === t.key);
      return achievement ? [{ achievement, trophy: t }] : [];
    })
    .sort(
      (a, b) =>
        b.trophy.lastEarnedOn.localeCompare(a.trophy.lastEarnedOn) ||
        (order.get(a.achievement.key) ?? 0) - (order.get(b.achievement.key) ?? 0),
    )
    .slice(0, limit);
}

/** A coach award given in a game: the player and which award. */
export interface GameAward {
  player_id: string;
  achievement_key: string;
}

/** The coach awards given in one game. Staff only: row security shows a parent their own child's. */
export function useGameAwards(gameId: string, keys: readonly string[], enabled = true) {
  return useQuery({
    queryKey: trophyKeys.game(gameId),
    enabled: enabled && keys.length > 0,
    queryFn: async (): Promise<GameAward[]> => {
      const { data, error } = await supabase
        .from('player_achievements')
        .select('player_id, achievement_key')
        .eq('game_id', gameId)
        .in('achievement_key', [...keys]);
      if (error) throw dbError(error);
      return data;
    },
  });
}

/** Give (or take back) a coach award for one game. */
export function useSetGameAward(gameId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (v: { playerId: string; key: string; on: boolean }) => {
      const { error } = await supabase.rpc(v.on ? 'award_game_achievement' : 'revoke_game_achievement', {
        p_game_id: gameId,
        p_player_id: v.playerId,
        p_key: v.key,
      });
      if (error) throw dbError(error);
    },
    onSettled: (_d, _e, v) =>
      Promise.all([
        qc.invalidateQueries({ queryKey: trophyKeys.game(gameId) }),
        qc.invalidateQueries({ queryKey: trophyKeys.player(v.playerId) }),
      ]),
  });
}

/** The coach awards given at one practice (D149). Staff only, like the game ones. */
export function usePracticeAwards(practiceId: string, keys: readonly string[], enabled = true) {
  return useQuery({
    queryKey: trophyKeys.practice(practiceId),
    enabled: enabled && keys.length > 0,
    queryFn: async (): Promise<GameAward[]> => {
      const { data, error } = await supabase
        .from('player_achievements')
        .select('player_id, achievement_key')
        .eq('practice_id', practiceId)
        .in('achievement_key', [...keys]);
      if (error) throw dbError(error);
      return data;
    },
  });
}

/** Player id → how many times they hold each of these awards, across every event. Staff only. */
export function useAwardCounts(teamId: string, playerIds: readonly string[], keys: readonly string[]) {
  const key = [...keys].sort().join(',');
  return useQuery({
    queryKey: [...trophyKeys.counts(teamId, key), [...playerIds].sort().join(',')],
    enabled: playerIds.length > 0 && keys.length > 0,
    queryFn: async (): Promise<GameAward[]> => {
      const { data, error } = await supabase
        .from('player_achievements')
        .select('player_id, achievement_key')
        .in('player_id', [...playerIds])
        .in('achievement_key', [...keys]);
      if (error) throw dbError(error);
      return data;
    },
  });
}

/** Give (or take back) a coach award for one practice. */
export function useSetPracticeAward(practiceId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (v: { playerId: string; key: string; on: boolean }) => {
      const { error } = await supabase.rpc(
        v.on ? 'award_practice_achievement' : 'revoke_practice_achievement',
        { p_practice_id: practiceId, p_player_id: v.playerId, p_key: v.key },
      );
      if (error) throw dbError(error);
    },
    onSettled: (_d, _e, v) =>
      Promise.all([
        qc.invalidateQueries({ queryKey: trophyKeys.practice(practiceId) }),
        qc.invalidateQueries({ queryKey: ['trophies', 'counts'] }),
        qc.invalidateQueries({ queryKey: trophyKeys.player(v.playerId) }),
      ]),
  });
}
