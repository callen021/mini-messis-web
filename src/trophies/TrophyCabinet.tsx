import { useState } from 'react';
import { Link } from 'react-router';
import { Group, Section } from '@/components/List';
import { errorMessage } from '@/lib/supabase';
import { useCurrentTeam } from '@/teams/TeamContext';
import { type Achievement, recentTrophies, type Trophy, useAchievements, useTrophies } from './api';
import { BadgeButton } from './BadgeButton';
import { BadgeSheet } from './BadgeSheet';

/** How many badges the compact cabinet shows before View All. */
export const CABINET_SIZE = 5;

/**
 * The Trophy Cabinet, compact (D144): the five badges earned most recently, a count on one earned
 * more than once, and View All. For the child's confirmed parent on their page, and for coaches on
 * the player's page. Soccer teams only: the caller decides whether to render it.
 */
export function TrophyCabinet({
  playerId,
  playerName,
  from,
}: {
  playerId: string;
  playerName: string;
  /** Where the full collection goes back to. */
  from: { to: string; label: string };
}) {
  const { sport } = useCurrentTeam();
  const achievements = useAchievements(sport);
  const trophies = useTrophies(playerId);
  const [open, setOpen] = useState<{ achievement: Achievement; trophy: Trophy | null } | null>(null);

  const recent = recentTrophies(trophies.data ?? [], achievements.data ?? [], CABINET_SIZE);
  const earned = trophies.data?.length ?? 0;
  const viewAll = (
    <Link
      to={`/players/${playerId}/trophies`}
      state={{ from: from.to, fromLabel: from.label }}
      className="viewall"
      aria-label={`View all of ${playerName}’s trophies`}
    >
      View All
    </Link>
  );

  return (
    <>
      <Section>Trophies{earned > 0 ? ` · ${earned}` : ''}</Section>
      <Group className="cabinet">
        {trophies.isError || achievements.isError ? (
          <div className="empty" role="alert">
            {errorMessage(trophies.error ?? achievements.error)}
          </div>
        ) : trophies.isPending || achievements.isPending ? (
          <div className="empty">Loading…</div>
        ) : (
          <div className="cabinetrow">
            {recent.length > 0 ? (
              <div className="badges">
                {recent.map(({ achievement, trophy }) => (
                  <BadgeButton
                    key={achievement.key}
                    achievement={achievement}
                    trophy={trophy}
                    onOpen={() => setOpen({ achievement, trophy })}
                  />
                ))}
              </div>
            ) : (
              <p className="none">No trophies yet. The first drill at home earns one.</p>
            )}
            {viewAll}
          </div>
        )}
      </Group>
      <BadgeSheet badge={open} playerName={playerName} onClose={() => setOpen(null)} />
    </>
  );
}
