import { useState } from 'react';
import { Button } from '@/components/Button';
import { Footer, Group, Row, Section } from '@/components/List';
import { useToast } from '@/components/Toast';
import { useAuth } from '@/auth/AuthProvider';
import { type Game } from '@/games/api';
import { fmtDate, fmtTime } from '@/games/format';
import { type Practice } from '@/games/practices';
import { errorMessage } from '@/lib/supabase';
import { useCheckins, useGameCheckins, useSetGameWent, useSetWent } from './api';
import { teamToday } from './rotation';
import { eventStarted, practiceStarted, teamNowStamp, wentHeading } from './streak';

export interface WentChild {
  id: string;
  first_name: string;
}

type WentGame = Pick<Game, 'id' | 'game_date' | 'start_time' | 'opponent'>;

/** Rows a parent answered "Didn’t go" to, kept on the device: `p:<practice>:<child>` or `g:<game>:<child>`. */
const DISMISSED_KEY = 'mm.went.dismissed';
function readDismissed(): string[] {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(DISMISSED_KEY) ?? '[]');
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}
function useDismissed() {
  const [list, setList] = useState(readDismissed);
  const dismiss = (key: string) => {
    // the list only ever shows two days of events, so the last fifty answers are plenty
    const next = [...readDismissed().filter((k) => k !== key), key].slice(-50);
    try {
      localStorage.setItem(DISMISSED_KEY, JSON.stringify(next));
    } catch {
      // private mode: it stays hidden until the page is left
    }
    setList(next);
  };
  return { has: (key: string) => list.includes(key), dismiss };
}

/**
 * "We went" (D130, D138): a parent marks that their child was at a practice or a game, which
 * counts the day toward the streak. Offered only once it has started, never for a cancelled
 * practice, and only for a child whose link a coach confirmed. It can be taken back the same day.
 */
export function WentSection({
  practices = [],
  games = [],
  kids,
  timezone,
  today,
  title = 'Were you there?',
  dismissable = false,
}: {
  /** The practices to offer, already narrowed by the caller. */
  practices?: readonly Practice[];
  /** The games to offer, already narrowed by the caller. */
  games?: readonly WentGame[];
  /** The parent's confirmed children. */
  kids: readonly WentChild[];
  timezone: string | null;
  /** Today where the team plays. */
  today: string;
  /** The heading; `'auto'` names what is listed ("Team practice and game"). */
  title?: string;
  /** Offer "Didn’t go", which takes the row off the list on this device and counts for nothing. */
  dismissable?: boolean;
}) {
  const now = teamNowStamp(timezone);
  const dismissed = useDismissed();
  const startedPractices = practices.filter((p) => practiceStarted(p, now));
  const startedGames = games.filter((g) => eventStarted(g.game_date, g.start_time, now));
  const practiceRows = startedPractices.flatMap((p) =>
    kids.map((c) => ({ key: `p:${p.id}:${c.id}`, practice: p, child: c })),
  );
  const gameRows = startedGames.flatMap((g) =>
    kids.map((c) => ({ key: `g:${g.id}:${c.id}`, game: g, child: c })),
  );
  const shownPractices = dismissable ? practiceRows.filter((r) => !dismissed.has(r.key)) : practiceRows;
  const shownGames = dismissable ? gameRows.filter((r) => !dismissed.has(r.key)) : gameRows;
  if (!shownPractices.length && !shownGames.length) return null;
  const heading =
    title === 'auto'
      ? wentHeading(
          new Set(shownPractices.map((r) => r.practice.id)).size,
          new Set(shownGames.map((r) => r.game.id)).size,
        )
      : title;
  return (
    <>
      <Section>{heading}</Section>
      <Group>
        {shownPractices.map((r) => (
          <PracticeRow
            key={r.key}
            practice={r.practice}
            child={r.child}
            today={today}
            timezone={timezone}
            onDismiss={dismissable ? () => dismissed.dismiss(r.key) : undefined}
          />
        ))}
        {shownGames.map((r) => (
          <GameRow
            key={r.key}
            game={r.game}
            child={r.child}
            today={today}
            timezone={timezone}
            onDismiss={dismissable ? () => dismissed.dismiss(r.key) : undefined}
          />
        ))}
      </Group>
      <Footer>
        “We went” counts that day toward the streak. You can take it back the same day.
        {dismissable ? ' “Didn’t go” takes it off this list and counts for nothing.' : ''}
      </Footer>
    </>
  );
}

function PracticeRow({
  practice: p,
  child,
  today,
  timezone,
  onDismiss,
}: {
  practice: Practice;
  child: WentChild;
  today: string;
  timezone: string | null;
  onDismiss?: () => void;
}) {
  const checkins = useCheckins(child.id);
  const setWent = useSetWent(child.id);
  const toast = useToast();
  const row = (checkins.data ?? []).find((k) => k.practice_id === p.id);
  return (
    <WentRow
      label={`${child.first_name} · practice ${fmtDate(p.practice_date)}`}
      time={p.start_time}
      mark={row ?? null}
      today={today}
      timezone={timezone}
      busy={setWent.isPending || checkins.isPending}
      onDismiss={onDismiss}
      onSet={(value) =>
        setWent.mutate(
          { practiceId: p.id, went: value },
          {
            onError: (e) => toast(errorMessage(e)),
            onSuccess: () => toast(value ? `${child.first_name} · went to practice` : 'Taken back'),
          },
        )
      }
    />
  );
}

function GameRow({
  game: g,
  child,
  today,
  timezone,
  onDismiss,
}: {
  game: WentGame;
  child: WentChild;
  today: string;
  timezone: string | null;
  onDismiss?: () => void;
}) {
  const checkins = useGameCheckins(child.id);
  const setWent = useSetGameWent(child.id);
  const toast = useToast();
  const row = (checkins.data ?? []).find((k) => k.game_id === g.id);
  return (
    <WentRow
      label={`${child.first_name} · game ${fmtDate(g.game_date)}${g.opponent ? ` vs ${g.opponent}` : ''}`}
      time={g.start_time}
      mark={row ?? null}
      today={today}
      timezone={timezone}
      busy={setWent.isPending || checkins.isPending}
      onDismiss={onDismiss}
      onSet={(value) =>
        setWent.mutate(
          { gameId: g.id, went: value },
          {
            onError: (e) => toast(errorMessage(e)),
            onSuccess: () => toast(value ? `${child.first_name} · went to the game` : 'Taken back'),
          },
        )
      }
    />
  );
}

function WentRow({
  label,
  time,
  mark,
  today,
  timezone,
  busy,
  onSet,
  onDismiss,
}: {
  label: string;
  time: string | null;
  /** The saved "We went", if there is one. */
  mark: { set_by: string | null; created_at: string } | null;
  today: string;
  timezone: string | null;
  busy: boolean;
  onSet: (went: boolean) => void;
  /** "Didn’t go": offered beside "We went" until one of them is chosen. */
  onDismiss?: () => void;
}) {
  const { user } = useAuth();
  const went = mark !== null;
  // the server decides; this only hides a button that would be refused
  const canUndo =
    went && mark.set_by === user?.id && teamToday(timezone, new Date(mark.created_at)) === today;
  return (
    <Row label={label} detail={went ? 'Marked: we went' : time ? fmtTime(time) : undefined}>
      {went ? (
        canUndo ? (
          <Button size="sm" variant="gray" disabled={busy} onClick={() => onSet(false)}>
            Undo
          </Button>
        ) : (
          <span className="wentmark" role="img" aria-label="We went">
            ✓
          </span>
        )
      ) : (
        <span className="wentbtns">
          {onDismiss && (
            <Button size="sm" variant="gray" disabled={busy} onClick={onDismiss}>
              Didn’t go
            </Button>
          )}
          <Button size="sm" disabled={busy} onClick={() => onSet(true)}>
            We went
          </Button>
        </span>
      )}
    </Row>
  );
}
