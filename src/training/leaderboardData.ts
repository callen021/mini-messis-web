import { useQuery } from '@tanstack/react-query';
import { dbError } from '@/lib/errors';
import { supabase } from '@/lib/supabase';

export type LeaderboardPeriod = 'week' | 'month';
export type LeaderboardSort = 'drills' | 'streak';

/** One player on the leaderboard: exactly what the table shows (D144). */
export interface LeaderboardRow {
  player_id: string;
  name: string;
  /** At-home drill attempts in the period. */
  drills: number;
  /** Place by drills; players level on a count share a place. */
  rank: number;
  /** Current streak in days, as the streak card counts it. */
  streak: number;
  /** The signed-in parent's own child. */
  mine: boolean;
}

export interface Champion {
  player_id: string;
  name: string;
  drills: number;
}

export interface Leaderboard {
  period: LeaderboardPeriod;
  /** Today where the team plays; every date here is the server's. */
  today: string;
  starts_on: string;
  ends_on: string;
  previous: { starts_on: string; ends_on: string; champions: Champion[] };
  rows: LeaderboardRow[];
}

/**
 * A team's at-home drills for this week (Monday to Sunday) or this calendar month, and who won
 * the period before. Coaches, assistant coaches and parents with a confirmed child on the team.
 */
export function useLeaderboard(teamId: string, period: LeaderboardPeriod) {
  return useQuery({
    queryKey: ['training', 'leaderboard', teamId, period] as const,
    queryFn: async (): Promise<Leaderboard> => {
      const { data, error } = await supabase.rpc('team_training_leaderboard', {
        p_team_id: teamId,
        p_period: period,
      });
      if (error) throw dbError(error);
      return data as unknown as Leaderboard;
    },
    // scores change while the page is open on someone else's phone
    staleTime: 30_000,
  });
}

/**
 * The rows in the order asked for: most first, then the other number, then the name. The order
 * the server sent (by drills) is never changed for a parent's own child: they are only marked.
 */
export function sortLeaderboard(rows: readonly LeaderboardRow[], by: LeaderboardSort): LeaderboardRow[] {
  const other: LeaderboardSort = by === 'drills' ? 'streak' : 'drills';
  return [...rows].sort((a, b) => b[by] - a[by] || b[other] - a[other] || a.name.localeCompare(b.name));
}

/** Gold, silver or bronze for the top three places by drills; none for a count of zero. */
export function medalFor(row: Pick<LeaderboardRow, 'rank' | 'drills'>): 'gold' | 'silver' | 'bronze' | null {
  if (row.drills <= 0) return null;
  return row.rank === 1 ? 'gold' : row.rank === 2 ? 'silver' : row.rank === 3 ? 'bronze' : null;
}

const parse = (iso: string): Date => new Date(`${iso}T12:00:00`);

/** "Dec 7 – 13", "Nov 30 – Dec 6", or "November" for a month. */
export function periodLabel(period: LeaderboardPeriod, startsOn: string, endsOn: string): string {
  const a = parse(startsOn);
  const b = parse(endsOn);
  if (period === 'month') return a.toLocaleDateString('en-US', { month: 'long' });
  const month = (d: Date) => d.toLocaleDateString('en-US', { month: 'short' });
  return a.getMonth() === b.getMonth()
    ? `${month(a)} ${a.getDate()} – ${b.getDate()}`
    : `${month(a)} ${a.getDate()} – ${month(b)} ${b.getDate()}`;
}

/** "Kid A", "Kid A and Kid B", "Kid A, Kid B and Kid C". */
export function nameList(names: readonly string[]): string {
  if (names.length <= 1) return names[0] ?? '';
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}
