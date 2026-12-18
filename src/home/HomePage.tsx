import { useEffect, useMemo, useState } from 'react';
import { Link, Navigate } from 'react-router';
import { LoadingScreen, useIsStaff } from '@/auth/guards';
import { AnnouncementBanner } from '@/board/AnnouncementBanner';
import { Badge } from '@/components/Badge';
import { Button, Toolbar } from '@/components/Button';
import { DirectionsIcon } from '@/components/icons';
import { Footer, Group, Row, Section } from '@/components/List';
import { Page } from '@/components/Page';
import { Tile, Tiles } from '@/components/Tile';
import { useToast } from '@/components/Toast';
import { useGames, usePlayerStats } from '@/games/api';
import { directionsUrl } from '@/games/directions';
import { fmtDate, fmtTime, HOME_AWAY_LABEL, todayISO } from '@/games/format';
import { downloadScheduleIcs } from '@/games/ics';
import { usePractices } from '@/games/practices';
import { mergeSchedule } from '@/games/recurrence';
import { scheduleEvents } from '@/games/schedule-ics';
import { formatStat, profileTiles } from '@/games/stats';
import { countdown, timingLabel } from '@/games/timing';
import { ChildClockRow } from '@/clock/ChildClockRow';
import { useCurrentPlan, useFormations, useMyChildLinks } from '@/lineups/api';
import { toEnginePeriods } from '@/lineups/convert';
import { errorMessage } from '@/lib/supabase';
import { usePlayerAllergies, usePlayerDetails } from '@/players/api';
import { AllergySummary } from '@/players/AllergySummary';
import { familyLabel, snackCardLabel, snackWanted } from '@/snacks/snacks';
import { useSnackFamily } from '@/snacks/useSnackFamily';
import { useRsvps, useSetRsvp } from '@/rsvp/api';
import { RsvpControl } from '@/rsvp/RsvpControl';
import { RSVP_LABEL, parentLocked, repliesFor, statusOf } from '@/rsvp/rsvp';
import { useSkillBestRows } from '@/skills/bests';
import { SkillsBests } from '@/skills/SkillsBests';
import { textColor } from '@/sports/colors';
import { SPORTS, chipLabel } from '@/sports/definitions';
import { positionName } from '@/sports/positions';
import { type Player } from '@/teams/api';
import { useCurrentTeam } from '@/teams/TeamContext';
import { StreakIndicators } from '@/training/StreakIndicator';
import { TROPHY_SPORTS } from '@/trophies/api';
import { TrophyCabinet } from '@/trophies/TrophyCabinet';
import { ChildSwitcher } from './children';
import { useMyKids } from './useMyKids';
import { nextEvent } from './next';

/** Ticks every half minute so countdowns stay honest while the tab is open. */
function useNow(stepMs = 30_000): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = window.setInterval(() => setNow(new Date()), stepMs);
    return () => window.clearInterval(t);
  }, [stepMs]);
  return now;
}

/**
 * The child's tab (D53): my child, the next event, their positions, trophies (D144, soccer), season,
 * skills and details.
 * A parent lands here; a coach or assistant with a linked child on the team has it too (D135).
 * With two or more children the name on top switches between them, remembered on the device.
 */
export function HomePage() {
  const { sport } = useCurrentTeam();
  const isStaff = useIsStaff();
  const { kids: mine, child, confirmed, select, isPending } = useMyKids();

  if (isPending) return <LoadingScreen label="Loading your player…" />;
  // a coach with no child of their own on the team has no such tab
  if (isStaff && !child) return <Navigate to="/field" replace />;

  if (!child) {
    return (
      <Page title="My player" sub="No child is linked to your account yet">
        <Group>
          <Row
            label="Ask the coach to link your child"
            detail="Once you are linked to your child, this tab shows their next game, positions, season and skills."
          />
        </Group>
        <Footer>
          Use the coach’s invite link again to pick your child, or ask the coach to link them from Settings →
          Members.
        </Footer>
      </Page>
    );
  }

  // at-home Training (D131): soccer only, and only for a child whose link a coach confirmed
  const training = sport === 'soccer' && confirmed;

  return (
    <Page
      action={training ? <StreakIndicators kids={[child]} named={false} /> : undefined}
      title={<ChildSwitcher kids={mine} child={child} onSelect={select} />}
      documentTitle={child.first_name}
      sub={`What’s next for ${child.first_name}`}
    >
      <AnnouncementBanner />
      <ChildHome key={child.id} child={child} kids={mine} />
    </Page>
  );
}

function ChildHome({ child, kids }: { child: Player; kids: readonly Player[] }) {
  const { teamId, team, sport } = useCurrentTeam();
  const S = SPORTS[sport];
  const toast = useToast();
  const now = useNow();
  const games = useGames(teamId);
  const practices = usePractices(teamId);
  const plan = useCurrentPlan(teamId);
  const { formationFor } = useFormations();
  const stats = usePlayerStats(teamId, null);
  const links = useMyChildLinks();
  const rsvps = useRsvps(teamId);
  const setRsvp = useSetRsvp(teamId);
  const snack = useSnackFamily();
  const confirmed = links.data?.get(child.id) === 'approved';
  const hasSkills = useSkillBestRows(child.id, true).rows.length > 0;

  const today = todayISO();
  const schedule = useMemo(
    () => mergeSchedule(games.data ?? [], practices.data ?? [], today),
    [games.data, practices.data, today],
  );
  const next = nextEvent(schedule);
  const live = (games.data ?? []).find((g) => g.status === 'live') ?? null;
  const periods = useMemo(() => toEnginePeriods(plan.periods), [plan.periods]);
  const N = periods.length;
  const colors = (team.colors ?? {}) as Record<string, string>;
  const row = stats.data?.find((r) => r.player_id === child.id);
  const inPlan = periods.some((q) => q.slots.includes(child.id));

  // the next event the team's snack setting covers: with "games" that is never a practice
  const snackEvent =
    schedule.find(
      (it) =>
        snackWanted(team.snack_signup, it.kind) &&
        !(it.kind === 'practice' && it.practice.status === 'cancelled'),
    ) ?? null;
  const snackSlot = snackEvent ? (snackEvent.kind === 'game' ? snackEvent.game : snackEvent.practice) : null;
  const snackWho = snackSlot?.snack_player_id ? snack.nameOf(snackSlot.snack_player_id) : undefined;
  const snackDetail = !snackEvent
    ? undefined
    : [
        snackEvent.kind === 'game' ? `vs ${snackEvent.game.opponent}` : null,
        fmtDate(snackEvent.date),
        !snackSlot?.snack_player_id
          ? 'nobody has signed up yet'
          : kids.some((k) => k.id === snackSlot.snack_player_id)
            ? 'you’re bringing them'
            : snackWho
              ? familyLabel(snackWho)
              : 'a family has signed up',
      ]
        .filter(Boolean)
        .join(' · ');

  const addToCalendar = () => {
    if (!next) return;
    const events = scheduleEvents([next], team.name);
    downloadScheduleIcs(team.name, events, team.timezone);
    toast('Event ready for your calendar');
  };

  /* ---------- next up ---------- */
  let nextCard: React.ReactNode;
  if (live) {
    nextCard = (
      <Group className="livecard">
        <Row
          to={`/games/${live.id}`}
          state={{ from: '/home', fromLabel: child.first_name }}
          label={<b>In progress · vs {live.opponent}</b>}
          detail={`US ${live.us} – ${live.them} THEM · tap for the score and lineup`}
          chevron
        >
          <Badge status="live">Live</Badge>
        </Row>
      </Group>
    );
  } else if (!next) {
    nextCard = (
      <Group>
        <Row
          label="Nothing on the schedule yet"
          detail="The coach adds games and practices on the Schedule tab."
        />
      </Group>
    );
  } else {
    const isGame = next.kind === 'game';
    const title = isGame ? `vs ${next.game.opponent}` : 'Practice';
    const date = next.date;
    const time = next.time;
    const end = isGame ? null : next.practice.end_time;
    const location = isGame ? next.game.location : next.practice.location;
    const address = isGame ? next.game.address : next.practice.address;
    const notes = isGame ? next.game.parent_notes : next.practice.notes;
    const homeAway = isGame && next.game.home_away ? HOME_AWAY_LABEL[next.game.home_away] : '';
    const href = isGame ? `/games/${next.game.id}` : `/practices/${next.practice.id}`;
    const directions = directionsUrl(address, location);
    // RSVP (D107): Going / Can't make it above Directions, the current choice highlighted
    const ev = isGame
      ? ({ kind: 'game', id: next.game.id } as const)
      : ({ kind: 'practice', id: next.practice.id } as const);
    const replies = repliesFor(rsvps.data ?? [], ev);
    const locked = isGame
      ? parentLocked({ kind: 'game', status: next.game.status }, now)
      : parentLocked({ kind: 'practice', status: next.practice.status, date, time }, now);
    // snack signup (D115): this family's turn shows on the card, with the allergies to mind
    const slot = isGame ? next.game : next.practice;
    const bringingSnacks =
      snackWanted(team.snack_signup, next.kind) && kids.some((k) => k.id === slot.snack_player_id);
    nextCard = (
      <Group className="homecard">
        <Row
          to={href}
          state={isGame ? { from: '/home', fromLabel: child.first_name } : undefined}
          label={
            <>
              <b>{title}</b> <span className="countdown">{countdown(date, time, now)}</span>
            </>
          }
          detail={
            <>
              <b className="when">
                {fmtDate(date, true)}
                {time ? ` · ${fmtTime(time)}` : ''}
                {time && end ? ` – ${fmtTime(end)}` : ''}
              </b>
              {[location, address, homeAway].filter(Boolean).join(' · ')}
              {notes && (
                <>
                  <br />
                  {notes}
                </>
              )}
            </>
          }
          chevron
        >
          <Badge status="upcoming" className={timingLabel(date, today) === 'Upcoming' ? undefined : 'soon'}>
            {timingLabel(date, today)}
          </Badge>
        </Row>
        {bringingSnacks && (
          <p className="snacknote" role="status">
            <b>You’re bringing snacks.</b>{' '}
            <AllergySummary teamId={teamId} bare label="Allergies on the team" />
          </p>
        )}
        <div className="rsvpblock">
          {/* one reply line per child on this team (D135), whichever child is selected */}
          {kids.map((k) => (
            <RsvpControl
              key={k.id}
              status={statusOf(replies, k.id)}
              playerName={k.first_name}
              locked={locked}
              busy={setRsvp.isPending}
              onSet={(s) =>
                setRsvp.mutate(
                  { event: ev, playerId: k.id, status: s },
                  {
                    onError: (e) => toast(errorMessage(e)),
                    onSuccess: () => {
                      toast(s === 'none' ? 'Reply cleared' : `${k.first_name} · ${RSVP_LABEL[s]}`);
                      void snack.afterRsvp(ev, slot, k.id, s);
                    },
                  },
                )
              }
            />
          ))}
          {locked && (
            <p className="rsvpnote">
              Replies are closed: the {isGame ? 'game' : 'practice'} has started. Ask the coach to change it.
            </p>
          )}
        </div>
        <Toolbar className="livebar">
          {directions && (
            <a className="btn tinted" href={directions} target="_blank" rel="noopener noreferrer">
              <DirectionsIcon style={{ width: 18, height: 18, marginRight: 6 }} />
              Directions
            </a>
          )}
          <Button variant="gray" onClick={addToCalendar}>
            Add to calendar
          </Button>
        </Toolbar>
      </Group>
    );
  }

  // who the child is lives on their info page (D153); this page only links to it, with a nudge
  // while the birthdate, the shirt size or the allergies answer is still missing
  const details = usePlayerDetails(child.id, confirmed);
  const allergies = usePlayerAllergies(child.id, confirmed);
  const toAdd =
    confirmed &&
    details.isSuccess &&
    allergies.isSuccess &&
    (!details.data?.birthdate || !details.data.shirt_size || !allergies.data?.status);
  const infoRow = (
    <Row
      to={`/players/${child.id}`}
      state={{ from: '/home', fromLabel: child.first_name }}
      label={`${child.first_name}’s info`}
      detail={confirmed ? 'Contacts, birthdate, shirt size, allergies' : 'Contacts'}
      chevron
    >
      {toAdd && <span className="pill">Add details</span>}
    </Row>
  );

  return (
    <>
      <Section>{live ? 'Right now' : 'Next up'}</Section>
      {nextCard}
      {/* the child's place in a game in progress; nothing about the next game (the Field tab has it) */}
      {live && (
        <>
          <Section>{child.first_name} in this game</Section>
          <Group>
            {team.time_mode === 'clock' ? (
              <ChildClockRow child={child} live={live} periods={periods} formationFor={formationFor} />
            ) : N === 0 || !inPlan ? (
              <Row
                label={
                  N === 0
                    ? 'The coach hasn’t set a lineup yet'
                    : `${child.first_name} isn’t in the lineup yet`
                }
                detail="Positions appear here as soon as the coach assigns them. The Team tab shows everyone."
              />
            ) : (
              <div className="prow stack homepos">
                <div className="qchips">
                  {periods.map((q, qi) => {
                    const f = formationFor(q.formation);
                    const i = q.slots.indexOf(child.id);
                    const pos = i < 0 ? undefined : f.positions[i];
                    const col = pos ? (colors[S.group(pos.role)] ?? '#888') : undefined;
                    const full = pos ? positionName(S, pos.code, pos.role) : 'Sitting out';
                    return (
                      <div key={qi} className="qcell">
                        <span className="qlab">{chipLabel(S, N, qi)}</span>
                        <span
                          className={`qchip${pos ? ' on' : ' empty'}`}
                          style={col ? { background: col, color: textColor(col) } : undefined}
                          aria-label={`${S.periodName(N)} ${qi + 1}: ${full}`}
                          title={full}
                        >
                          {pos?.code ?? '–'}
                        </span>
                        <span className="qname">{pos ? full : 'out'}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </Group>
        </>
      )}

      {/* snack signup (D115): its own section, named for the event it is for, and only when the
          team's snack setting covers something coming up */}
      {snackEvent && (
        <>
          <Section>Snacks</Section>
          <Group>
            <Row
              to="/snacks"
              icon="🍎"
              iconColor="var(--green)"
              label={snackCardLabel(snackEvent)}
              detail={snackDetail}
              chevron
            />
          </Group>
        </>
      )}

      {/* the Trophy Cabinet (D144): soccer, and a child whose link a coach confirmed */}
      {confirmed && TROPHY_SPORTS.includes(sport) && (
        <TrophyCabinet
          playerId={child.id}
          playerName={child.first_name}
          from={{ to: '/home', label: child.first_name }}
        />
      )}

      <Section>Season</Section>
      <Link
        to="/team?view=season"
        className="tileslink"
        aria-label={`${child.first_name}’s season. Open the team’s season stats`}
      >
        <Tiles cols={4}>
          {profileTiles(S, team.time_mode === 'clock').map((c, i) => (
            <Tile key={`${c.key}-${i}`} label={c.label} value={row ? formatStat(row, c.key) : '–'} />
          ))}
        </Tiles>
      </Link>

      {/* only the tests with a result, recorded at home or by a coach; none at all, no section (D148) */}
      {hasSkills && (
        <>
          <Section>Skills · personal bests</Section>
          <Group>
            <SkillsBests playerId={child.id} playerName={child.first_name} onlyWithResults />
          </Group>
          <Footer>
            The line is the trend over the last sessions; PB marks a new personal best. Tap a test for every
            result.{' '}
            <Link to={`/players/${child.id}/skills`} state={{ from: '/home', fromLabel: child.first_name }}>
              Full skills history
            </Link>
          </Footer>
        </>
      )}

      {/* the last thing on the page: one row to the child's info, never the details themselves */}
      <Section>Details</Section>
      <Group>
        {infoRow}
        {!confirmed && (
          <Row
            label={`Your coach will confirm your link to ${child.first_name} to show their details.`}
            detail="Birthdate, shirt size and skill results appear once a coach confirms you are their parent."
          />
        )}
      </Group>
    </>
  );
}
