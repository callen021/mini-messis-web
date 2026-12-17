import { useMemo } from 'react';
import { Button, Toolbar } from '@/components/Button';
import { Footer, Group, Row, Section } from '@/components/List';
import { Switch } from '@/components/Switch';
import { useToast } from '@/components/Toast';
import { useGames } from '@/games/api';
import { completedGames } from '@/games/stats';
import { cn } from '@/lib/cn';
import { pinFirst } from '@/lib/pin';
import { errorMessage } from '@/lib/supabase';
import { useLiveGame } from '@/lineups/api';
import { useEveryoneBack, useSetAvailable } from '@/roster/api';
import { usePlannedGame, useSetRsvp } from '@/rsvp/api';
import { SPORTS, shortPeriod } from '@/sports/definitions';
import { type Player } from '@/teams/api';
import { useCurrentTeam } from '@/teams/TeamContext';
import { useGameClock, useStints } from './api';
import {
  PAUSED_CLOCK,
  formatClock,
  formatMinutes,
  isFullTime,
  isRunning,
  minutesBalance,
  playerTimes,
} from './clock';
import { pointsLabel } from './volleyball';
import { useServerNow } from './useNow';

/**
 * Team → Rotation for a clock-mode team (D72): one row per player with minutes this game as a
 * bar, the number of shifts and an on-field dot, updating live; a minutes balance summary,
 * informational only. Only a live game is shown (D147): between games every player reads 0 min and
 * a line links to the last finished game, whose page keeps its playing time.
 */
/** A game opened from here goes back here, with the Team tab still lit (D145). */
const FROM_ROTATION = { from: '/team?view=rotation', fromLabel: 'Rotation' } as const;

export function ClockRotationView({
  players,
  canEdit,
  highlight,
  ownOnly = false,
}: {
  players: Player[];
  canEdit: boolean;
  highlight: ReadonlySet<string>;
  /** A parent on a team whose stats are set to "Own" (D134): only their own children's rows, no team balance. */
  ownOnly?: boolean;
}) {
  const { teamId, team, sport } = useCurrentTeam();
  // volleyball (D121): points on court, not minutes
  const played = (seconds: number) =>
    sport === 'volleyball' ? pointsLabel(seconds) : formatMinutes(seconds);
  const S = SPORTS[sport];
  const N = team.clock_periods;
  const toast = useToast();
  const live = useLiveGame(teamId);
  const games = useGames(teamId);
  const setAvailable = useSetAvailable(teamId);
  const everyoneBack = useEveryoneBack(teamId);
  const planned = usePlannedGame(teamId);
  const setRsvp = useSetRsvp(teamId);
  const parentOut = planned.parentOut;
  const game = live.data ?? null;
  const isLive = !!game;
  const lastGame = isLive ? null : (completedGames(games.data ?? [])[0] ?? null);
  const clockQ = useGameClock(game?.id, isLive, isLive);
  const stintsQ = useStints(game?.id, isLive, isLive);
  // between games nothing is read, and nothing left in the cache is shown
  const clock = (isLive ? clockQ.data : undefined) ?? PAUSED_CLOCK;
  const stints = isLive ? stintsQ.data : undefined;
  const now = useServerNow(isLive && isRunning(clock));

  // a parent's "can't make it" for the planned game counts as out here too (D107)
  const active = players.filter((p) => p.is_available && !parentOut.has(p.id));
  const allOuts = players.filter((p) => !p.is_available || parentOut.has(p.id));
  const outs = ownOnly ? allOuts.filter((p) => highlight.has(p.id)) : allOuts;
  const times = useMemo(
    () =>
      playerTimes(
        stints ?? [],
        clock,
        now,
        players.map((p) => p.id),
      ),
    [stints, clock, now, players],
  );
  const max = Math.max(1, ...active.map((p) => times.get(p.id)?.seconds ?? 0));
  const bal = minutesBalance(active.map((p) => times.get(p.id)?.seconds ?? 0));
  const ordered = ownOnly
    ? active.filter((p) => highlight.has(p.id))
    : highlight.size
      ? pinFirst(active, (p) => highlight.has(p.id))
      : active;

  const toggle = (p: Player, on: boolean) => {
    if (on && parentOut.has(p.id) && planned.game) {
      // the coach overrides the parent's reply for that game (which also lifts the coach flag)
      setRsvp.mutate(
        { event: { kind: 'game', id: planned.game.id }, playerId: p.id, status: 'going' },
        { onError: (e) => toast(errorMessage(e)) },
      );
      toast(`${p.first_name} is back in · reply set to Going`);
      return;
    }
    setAvailable.mutate({ id: p.id, available: on }, { onError: (e) => toast(errorMessage(e)) });
    toast(on ? `${p.first_name} is back in` : `${p.first_name} out`);
  };

  const row = (p: Player, isOut: boolean) => {
    const t = times.get(p.id);
    const secs = t?.seconds ?? 0;
    return (
      <div
        key={p.id}
        className={cn(
          'prow minrow',
          isOut && 'out',
          t?.onField && !isOut && 'onfield',
          highlight.has(p.id) && 'mine',
        )}
      >
        {canEdit && (
          <Switch
            label={
              isOut
                ? `${p.first_name} is out — tap to make active`
                : `${p.first_name} is playing today — tap to mark out`
            }
            size="sm"
            checked={!isOut}
            onChange={(on) => toggle(p, on)}
          />
        )}
        <div className="pname">
          {p.first_name}
          {p.jersey_number && <small>#{p.jersey_number}</small>}
        </div>
        {isOut && parentOut.has(p.id) && (
          <span className="pnote">
            {planned.byParent.has(p.id) ? 'Parent: can’t make it' : 'Out for this game'}
          </span>
        )}
        {!isOut && (
          <div
            className="minutes"
            role="img"
            aria-label={`${p.first_name}: ${played(secs)}, ${t?.shifts ?? 0} shift${t?.shifts === 1 ? '' : 's'}${t?.onField ? `, on the field at ${t.code}` : ''}`}
          >
            <div className="minbar">
              {/* own-only parents: a full bar, never scaled against other players (D134) */}
              <i style={{ width: `${ownOnly ? (secs > 0 ? 100 : 0) : Math.round((100 * secs) / max)}%` }} />
            </div>
            <span className="mintext">
              <b>{played(secs)}</b> · {t?.shifts ?? 0} shift{t?.shifts === 1 ? '' : 's'}
              {t?.onField ? ` · on at ${t.code}` : ''}
            </span>
          </div>
        )}
      </div>
    );
  };

  const title = !game
    ? 'Playing time'
    : `Playing time · vs ${game.opponent} · ${isFullTime(clock, N) ? 'full time' : `${shortPeriod(S, N, Math.min(clock.periodIndex, N - 1))} ${formatClock(clock.clockSeconds + (isRunning(clock) ? Math.max(0, Math.floor((now - Date.parse(clock.runningSince ?? '')) / 1000)) : 0))}`}`;

  return (
    <>
      {canEdit && outs.length > 0 && (
        <Toolbar>
          <Button
            variant="gray"
            onClick={() =>
              everyoneBack.mutate(undefined, {
                onError: (e) => toast(errorMessage(e)),
                onSuccess: () => toast('Everyone is active'),
              })
            }
          >
            Everyone’s back
          </Button>
        </Toolbar>
      )}
      {!isLive && (
        <Group>
          {lastGame ? (
            <Row
              to={`/games/${lastGame.id}`}
              state={FROM_ROTATION}
              label="No game in progress"
              detail={`Last game: vs ${lastGame.opponent} · see its playing time`}
              chevron
            />
          ) : (
            <Row label="No game in progress" />
          )}
        </Group>
      )}
      {(!ownOnly || ordered.length > 0 || !outs.length) && (
        <>
          <Section>{title}</Section>
          <Group>
            {ordered.map((p) => row(p, false))}
            {ownOnly
              ? !ordered.length && (
                  <div className="prow">
                    Your child’s playing time appears here once you’re linked to a player.
                  </div>
                )
              : !active.length && <div className="prow">Add players on the Roster view.</div>}
          </Group>
        </>
      )}
      {outs.length > 0 && (
        <>
          <Section>Out this game</Section>
          <Group>{outs.map((p) => row(p, true))}</Group>
        </>
      )}
      {game && !ownOnly && (
        <>
          <Section>Balance</Section>
          <Group>
            <div className="balance">
              {bal ? (
                <>
                  <p>
                    Range{' '}
                    <b>
                      {bal.min}–{bal.max}
                    </b>{' '}
                    min · average <b>{bal.average}</b>
                  </p>
                  <div
                    className="meter"
                    role="img"
                    aria-label={`Playing time spread: least ${bal.min}, most ${bal.max} minutes`}
                  >
                    <i className={bal.spread ? 'spread' : undefined} style={{ width: `${bal.percent}%` }} />
                  </div>
                  <p>
                    {bal.spread
                      ? 'Consider giving more time to the players with fewer minutes.'
                      : 'Playing time is reasonably balanced.'}
                  </p>
                </>
              ) : (
                <p>Add players to begin.</p>
              )}
            </div>
          </Group>
        </>
      )}
      <Footer>
        {isLive
          ? 'Minutes come from the game clock and update live. Substitutions are made on the Field tab.'
          : lastGame
            ? 'Minutes start again with the next game. The last game’s playing time is on its page, where staff can correct it.'
            : 'Start a game on the Field tab; the clock and substitutions there feed this view.'}
      </Footer>
    </>
  );
}
