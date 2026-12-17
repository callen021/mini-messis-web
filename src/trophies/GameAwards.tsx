import { type Player } from '@/teams/api';
import { useCurrentTeam } from '@/teams/TeamContext';
import { AwardsSection } from './AwardsSection';
import { useAchievements, useGameAwards, useSetGameAward } from './api';

/**
 * Coach awards on a game's page (D144): Golden Glove and The Wall, each given to any number of
 * players for this game, once per player. A coach or assistant coach taps an award and then the
 * players; tapping a player again takes it back. Soccer, staff, and a game that has started: the
 * game page decides whether to render it.
 */
export function GameAwards({ gameId, players }: { gameId: string; players: readonly Player[] }) {
  const { sport } = useCurrentTeam();
  const achievements = useAchievements(sport);
  // the game badges a coach gives; Practice MVP belongs to a practice (D149)
  const awards = (achievements.data ?? []).filter((a) => a.award_type === 'coach' && a.category === 'game');
  const given = useGameAwards(
    gameId,
    awards.map((a) => a.key),
  );
  const set = useSetGameAward(gameId);

  return (
    <AwardsSection
      awards={awards}
      given={given.data ?? []}
      players={players}
      nameOf={(id) => players.find((x) => x.id === id)?.first_name ?? 'Removed player'}
      event="game"
      pending={set.isPending}
      onSet={(v, o) => set.mutate(v, o)}
    />
  );
}
