import { useState } from 'react';
import { Footer, Group, Row, Section } from '@/components/List';
import { FormSheet } from '@/components/Sheet';
import { useToast } from '@/components/Toast';
import { cn } from '@/lib/cn';
import { errorMessage } from '@/lib/supabase';
import { type Achievement, badgeThumb, type GameAward } from './api';

/** A player as the picker shows them. */
export interface AwardPlayer {
  id: string;
  first_name: string;
  jersey_number: string | null;
}

/**
 * The "Awards" section of an event's page and its picker (D144, D149): one row per coach award,
 * naming who holds it for this event; tapping it opens the players, where a tap gives the award
 * and a second tap takes it back. Shared by a game's page and a practice's.
 */
export function AwardsSection({
  awards,
  given,
  players,
  nameOf,
  counts,
  event,
  pending,
  onSet,
}: {
  awards: readonly Achievement[];
  given: readonly GameAward[];
  /** Who can be picked, in roster order. */
  players: readonly AwardPlayer[];
  /** A holder's name, for one who is no longer among `players`. */
  nameOf: (playerId: string) => string;
  /** How many of each award a player holds so far, shown on their button: `counts(key, playerId)`. */
  counts?: (key: string, playerId: string) => number;
  event: 'game' | 'practice';
  pending: boolean;
  onSet: (
    v: { playerId: string; key: string; on: boolean },
    o: { onSuccess: () => void; onError: (e: unknown) => void },
  ) => void;
}) {
  const toast = useToast();
  const [picking, setPicking] = useState<Achievement | null>(null);

  if (awards.length === 0) return null;
  const holders = (key: string): string[] =>
    given.filter((g) => g.achievement_key === key).map((g) => g.player_id);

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
              detail={ids.length > 0 ? ids.map(nameOf).join(', ') : `Not given for this ${event}`}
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
              {counts ? ' The number is how many each player has so far.' : ''}
            </p>
            <div className="pickgrid" role="group" aria-label={`${picking.name} for this ${event}`}>
              {players.map((p) => {
                const on = holders(picking.key).includes(p.id);
                const n = counts?.(picking.key, p.id);
                return (
                  <button
                    key={p.id}
                    type="button"
                    className={cn('pbtn', on && 'on')}
                    aria-pressed={on}
                    aria-label={n === undefined ? undefined : `${p.first_name}, ${n} so far`}
                    onClick={() => {
                      if (pending) return;
                      onSet(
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
                    {n !== undefined && <span className="pcount">×{n}</span>}
                  </button>
                );
              })}
              {players.length === 0 && <p className="awardhint">Nobody to give it to.</p>}
            </div>
          </>
        )}
      </FormSheet>
    </>
  );
}
