import { Footer, Group, Row, Section } from '@/components/List';
import { SPORTS } from '@/sports/definitions';
import { type SportKey } from '@/sports/types';
import { useEligibility } from './api';
import { NO_ELIGIBILITY, prefLevel } from './eligibility';

/**
 * Eligible positions on a player's info page (D117), coaches and assistants only, read-only since
 * D153: which position groups the player can play and which never, with a link to the one place
 * they are changed, the grid at /team/positions.
 */
export function EligibilitySection({
  playerId,
  playerName,
  teamId,
  sport,
}: {
  playerId: string;
  playerName: string;
  teamId: string;
  sport: SportKey;
}) {
  const S = SPORTS[sport];
  const elig = useEligibility(teamId);
  const groups = S.eligibility ?? [];
  if (!groups.length) return null;
  const map = elig.data ?? NO_ELIGIBILITY;
  const can = groups.filter(([key]) => prefLevel(map, playerId, key) !== 'never').map(([, label]) => label);
  const never = groups.filter(([key]) => prefLevel(map, playerId, key) === 'never').map(([, label]) => label);
  return (
    <>
      <Section>Positions</Section>
      <Group>
        <Row label="Can play" detail={elig.isPending ? 'Loading…' : can.join(' · ') || 'None'} />
        {never.length > 0 && <Row label="Never" detail={never.join(' · ')} />}
        <Row
          to="/team/positions"
          state={{ from: `/players/${playerId}`, fromLabel: playerName }}
          label="Change positions"
          detail="The whole team’s positions, under Team → Positions"
          chevron
        />
      </Group>
      <Footer>
        Auto-fill never puts {playerName} in a position marked Never; you can still place them anywhere by
        hand. Only coaches see this.
      </Footer>
    </>
  );
}
