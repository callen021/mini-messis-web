import { useState } from 'react';
import { useLocation, useParams } from 'react-router';
import { LoadingScreen } from '@/auth/guards';
import { Footer, Group, Section } from '@/components/List';
import { Page } from '@/components/Page';
import { errorMessage } from '@/lib/supabase';
import { type PlayerBackState, playerBack } from '@/skills/playerBack';
import { usePlayers } from '@/teams/api';
import { useCurrentTeam } from '@/teams/TeamContext';
import { type Achievement, TROPHY_SPORTS, type Trophy, useAchievements, useTrophies } from './api';
import { BadgeButton } from './BadgeButton';
import { BadgeSheet } from './BadgeSheet';

const CATEGORIES: readonly { key: string; title: string }[] = [
  { key: 'game', title: 'Games' },
  { key: 'practice', title: 'Practice' },
  { key: 'training', title: 'Training' },
  { key: 'championship', title: 'Champions' },
];

/**
 * A player's whole collection (D144), from View All on the cabinet: every badge of the sport,
 * the earned ones in colour with their count, the others in grey. Tapping one shows its detail.
 */
export function TrophiesPage() {
  const { playerId = '' } = useParams<{ playerId: string }>();
  const location = useLocation();
  const back = playerBack((location.state as PlayerBackState | null) ?? {}, { to: '/team', label: 'Team' });
  const { teamId, sport } = useCurrentTeam();
  const players = usePlayers(teamId);
  const hasTrophies = TROPHY_SPORTS.includes(sport);
  const achievements = useAchievements(sport);
  const trophies = useTrophies(playerId, hasTrophies);
  const [open, setOpen] = useState<{ achievement: Achievement; trophy: Trophy | null } | null>(null);

  if (players.isPending) return <LoadingScreen label="Loading trophies…" />;
  const player = players.data?.find((p) => p.id === playerId);
  const name = player?.first_name ?? 'This player';
  if (!player || !hasTrophies) {
    return (
      <Page title="Trophies" back={back}>
        <p className="sub">
          {player ? 'There are no trophies for this sport yet.' : 'This player is no longer on the roster.'}
        </p>
      </Page>
    );
  }
  if (trophies.isPending || achievements.isPending) return <LoadingScreen label="Loading trophies…" />;
  if (trophies.isError || achievements.isError) {
    return (
      <Page title="Trophies" back={back}>
        <p className="sub" role="alert">
          {errorMessage(trophies.error ?? achievements.error)}
        </p>
      </Page>
    );
  }

  const held = new Map(trophies.data.map((t) => [t.key, t]));
  const earned = achievements.data.filter((a) => held.has(a.key)).length;
  return (
    <Page
      title="Trophies"
      documentTitle={`Trophies · ${name}`}
      sub={`${name} has earned ${earned} of ${achievements.data.length} badges`}
      back={back}
      className="trophies"
    >
      {CATEGORIES.map((c) => {
        const list = achievements.data.filter((a) => a.category === c.key);
        if (list.length === 0) return null;
        return (
          <div key={c.key}>
            <Section>{c.title}</Section>
            <Group className="collection">
              {list.map((a) => {
                const trophy = held.get(a.key) ?? null;
                return (
                  <BadgeButton
                    key={a.key}
                    achievement={a}
                    trophy={trophy}
                    named
                    onOpen={() => setOpen({ achievement: a, trophy })}
                  />
                );
              })}
            </Group>
          </div>
        );
      })}
      <Footer>
        Badges in colour are earned; a number shows one earned more than once. Game badges follow the goals
        and assists the coach records, so a corrected score corrects them too.
      </Footer>
      <BadgeSheet badge={open} playerName={name} onClose={() => setOpen(null)} />
    </Page>
  );
}
