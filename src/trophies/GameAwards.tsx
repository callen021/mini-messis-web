import { useState } from 'react';
import { Footer, Group, Row, Section } from '@/components/List';
import { FormSheet } from '@/components/Sheet';
import { useToast } from '@/components/Toast';
import { cn } from '@/lib/cn';
import { errorMessage } from '@/lib/supabase';
import { type Player } from '@/teams/api';
import { useCurrentTeam } from '@/teams/TeamContext';
import { type Achievement, badgeThumb, useAchievements, useGameAwards, useSetGameAward } from './api';

/**
 * Coach awards on a game's page (D144): Golden Glove and The Wall, each given to any number of
 * players for this game, once per player. A coach or assistant coach taps an award and then the
 * players; tapping a player again takes it back. Soccer, staff, and a game that has started: the
 * game page decides whether to render it.
 */
export function GameAwards({ gameId, players }: { gameId: string; players: readonly Player[] }) {
  const { sport } = useCurrentTeam();
  const toast = useToast();
  const achievements = useAchievements(sport);
  const awards = (achievements.data ?? []).filter((a) => a.award_type === 'coach');
  const given = useGameAwards(
    gameId,
    awards.map((a) => a.key),
  );
  const set = useSetGameAward(gameId);
  const [picking, setPicking] = useState<Achievement | null>(null);

  if (awards.length === 0) return null;
  const holders = (key: string): string[] =>
    (given.data ?? []).filter((g) => g.achievement_key === key).map((g) => g.player_id);
  const nameOf = (id: string): string => {
    const p = players.find((x) => x.id === id);
    return p ? p.first_name : 'Removed player';
  };

  return (
    <>
      <Section>Awards</Section>
      <Group>
        {awards.map((a) => {
          const ids = holders(a.key);
          return (
            <Row
              key={a.key}
              className="awardrow"
              icon={<img src={badgeThumb(a)} alt="" width={30} height={30} />}
              onClick={() => setPicking(a)}
              label={a.name}
              detail={ids.length > 0 ? ids.map(nameOf).join(', ') : 'Not given for this game'}
              chevron
            />
          );
        })}
      </Group>
      <Footer>
        Awards you give show in each player’s Trophy Cabinet. Tap an award to give it or take it back.
      </Footer>

      <FormSheet
        open={!!picking}
        onClose={() => setPicking(null)}
        title={picking?.name}
        label={picking ? `Give ${picking.name}` : 'Give an award'}
        cancel="Done"
      >
        {picking && (
          <>
            <p className="awardhint">
              {picking.qualification}. Tap a player to give it; tap again to take it back.
            </p>
            <div className="pickgrid" role="group" aria-label={`${picking.name} for this game`}>
              {players.map((p) => {
                const on = holders(picking.key).includes(p.id);
                return (
                  <button
                    key={p.id}
                    type="button"
                    className={cn('pbtn', on && 'on')}
                    aria-pressed={on}
                    onClick={() => {
                      if (set.isPending) return;
                      set.mutate(
                        { playerId: p.id, key: picking.key, on: !on },
                        {
                          onSuccess: () =>
                            toast(
                              on
                                ? `${picking.name} taken back from ${p.first_name}`
                                : `${picking.name} · ${p.first_name}`,
                            ),
                          onError: (e) => toast(errorMessage(e)),
                        },
                      );
                    }}
                  >
                    {p.jersey_number && <b>#{p.jersey_number}</b>}
                    <span>{p.first_name}</span>
                  </button>
                );
              })}
            </div>
          </>
        )}
      </FormSheet>
    </>
  );
}
