import { type QueryClient, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { qk } from '@/lib/query-keys';

/** How often a live game's screens re-check the server while the app is on screen (D146). */
export const LIVE_RECHECK_MS = 15_000;

/**
 * Everything a live update could have changed, for after the live connection dropped and came back:
 * the team's lists (lineups, games, attendance, stats, board), any open game, practice or player.
 * Only queries on screen refetch now; the rest are marked stale and refetch when next shown.
 */
export function refreshAfterRejoin(qc: QueryClient, teamId: string, userId: string) {
  const keys: (readonly unknown[])[] = [
    qk.team(teamId),
    ['game'],
    ['practice'],
    ['player'],
    ['memberships'],
    ['pending-requests'],
    qk.guardians(userId),
  ];
  for (const queryKey of keys) void qc.invalidateQueries({ queryKey });
}

/**
 * A subscribe callback that calls `onRejoin` every time the channel is joined again after the
 * first time. A dropped connection loses the changes made meanwhile, and nothing replays them.
 */
export function rejoinWatcher(onRejoin: () => void) {
  let joined = false;
  return (status: string) => {
    if (status !== 'SUBSCRIBED') return;
    if (joined) onRejoin();
    joined = true;
  };
}

/** The live game's score, lineup, attendance and snacks. The clock and the stints poll on their own (D108). */
export function recheckLiveGame(qc: QueryClient, teamId: string, gameId: string) {
  void qc.invalidateQueries({
    queryKey: qk.game(gameId),
    predicate: (q) => q.queryKey[2] !== 'clock' && q.queryKey[2] !== 'stints',
  });
  for (const queryKey of [
    qk.liveGame(teamId),
    qk.games(teamId),
    qk.rsvps(teamId),
    ['team', teamId, 'lineups'],
    ['team', teamId, 'stats'],
  ])
    void qc.invalidateQueries({ queryKey });
}

/**
 * Safety net for a live update that never arrives (D146): while a game is live and the app is on
 * screen, re-check the game every 15 seconds. It stops when the phone is locked or the app is in
 * the background, and checks once straight away on coming back.
 */
export function useLiveRecheck(teamId: string, liveGameId: string | undefined) {
  const qc = useQueryClient();
  useEffect(() => {
    if (!liveGameId) return;
    let timer: ReturnType<typeof setInterval> | undefined;
    const recheck = () => recheckLiveGame(qc, teamId, liveGameId);
    const stop = () => {
      if (timer !== undefined) clearInterval(timer);
      timer = undefined;
    };
    const start = () => {
      stop();
      timer = setInterval(recheck, LIVE_RECHECK_MS);
    };
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        recheck();
        start();
      } else stop();
    };
    if (document.visibilityState === 'visible') start();
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      stop();
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [qc, teamId, liveGameId]);
}
