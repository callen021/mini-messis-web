import { useMemo } from 'react';
import { useRsvps } from '@/rsvp/api';
import { usePlayers } from '@/teams/api';
import { useCurrentTeam } from '@/teams/TeamContext';
import { type AwardPlayer, AwardsSection } from './AwardsSection';
import { useAchievements, useAwardCounts, usePracticeAwards, useSetPracticeAward } from './api';

/**
 * Coach awards on a practice's page (D149): Practice MVP, for any number of players who were
 * there, once each per practice. "There" is the practice's own attendance: every player on the
 * roster not marked Out for it (the server checks the same). Each button carries the player's
 * count so far, so the coach can spread it around. Soccer, staff and a practice that has started:
 * the practice page decides whether to render it. A cancelled practice shows it only while an
 * award given earlier is still there to take back.
 */
export function PracticeAwards({ practiceId, cancelled }: { practiceId: string; cancelled: boolean }) {
  const { teamId, sport } = useCurrentTeam();
  const achievements = useAchievements(sport);
  const awards = useMemo(
    () => (achievements.data ?? []).filter((a) => a.award_type === 'coach' && a.category === 'practice'),
    [achievements.data],
  );
  const keys = useMemo(() => awards.map((a) => a.key), [awards]);
  const roster = usePlayers(teamId);
  const rsvps = useRsvps(teamId);
  const given = usePracticeAwards(practiceId, keys);
  const set = useSetPracticeAward(practiceId);

  const players = useMemo((): AwardPlayer[] => {
    const out = new Set(
      (rsvps.data ?? [])
        .filter((r) => r.practice_id === practiceId && r.status === 'out')
        .map((r) => r.player_id),
    );
    const holders = new Set((given.data ?? []).map((g) => g.player_id));
    const all = roster.data ?? [];
    // a cancelled practice: nobody new, only those who hold it
    const list: AwardPlayer[] = all.filter((p) => holders.has(p.id) || (!cancelled && !out.has(p.id)));
    // a holder who has left the roster since can still have it taken back
    for (const id of holders)
      if (!all.some((p) => p.id === id)) list.push({ id, first_name: 'Removed player', jersey_number: null });
    return list;
  }, [roster.data, rsvps.data, given.data, practiceId, cancelled]);

  const ids = useMemo(() => (roster.data ?? []).map((p) => p.id), [roster.data]);
  const counts = useAwardCounts(teamId, ids, keys);
  const countOf = (key: string, playerId: string): number =>
    (counts.data ?? []).filter((c) => c.achievement_key === key && c.player_id === playerId).length;

  if (cancelled && !(given.data ?? []).length) return null;
  return (
    <AwardsSection
      awards={awards}
      given={given.data ?? []}
      players={players}
      nameOf={(id) => players.find((x) => x.id === id)?.first_name ?? 'Removed player'}
      counts={countOf}
      event="practice"
      pending={set.isPending}
      onSet={(v, o) => set.mutate(v, o)}
    />
  );
}
