import { useLocation, useNavigate } from 'react-router';
import { Row } from '@/components/List';
import { useCurrentTeam } from '@/teams/TeamContext';
import { useSkillBestRows } from './bests';
import { bestOf, defaultFor, fmtResult, mainSide } from './defaults';
import { Sparkline } from './Sparkline';

/**
 * One row per shown test: name, personal best, latest, a trend sparkline. Shared by the player
 * page and the parent home (D53). RLS already limits a parent to their own children's results.
 * A test with only results recorded at home shows those, labelled "At home" (D148).
 */
export function SkillsBests({
  playerId,
  playerName,
  onlyWithResults = false,
}: {
  playerId: string;
  playerName?: string;
  /** Leave out the tests that have no result yet (the child's page, D148). */
  onlyWithResults?: boolean;
}) {
  const { sport } = useCurrentTeam();
  const navigate = useNavigate();
  const location = useLocation();
  const { rows } = useSkillBestRows(playerId, onlyWithResults);

  if (rows.length === 0) return <div className="empty">No tests shown.</div>;
  return (
    <>
      {rows.map(({ test: t, results: all, home }) => {
        const list = mainSide(t, all);
        const best = bestOf(t, list);
        const last = all[all.length - 1];
        const draft = defaultFor(sport, t.key)?.draft;
        let detail: string;
        if (!all.length) detail = 'No results yet';
        else if (t.has_sides) {
          const r = bestOf(
            t,
            all.filter((x) => x.side === 'right'),
          );
          const l = bestOf(
            t,
            all.filter((x) => x.side === 'left'),
          );
          detail = `Best ${fmtResult(t, r)} · ${fmtResult(t, l)} · last ${fmtShort(last?.tested_on)}`;
        } else
          detail = `Best ${fmtResult(t, best)} · latest ${fmtResult(t, last)} · ${fmtShort(last?.tested_on)}`;
        if (home) detail = `At home · ${detail}`;
        const isPb = !!best && list.length > 1 && best.id === list[list.length - 1]?.id;
        return (
          <Row
            key={t.id}
            onClick={() =>
              void navigate(`/players/${playerId}/skills/${t.id}`, {
                state: { from: location.pathname, fromLabel: playerName ?? 'Skills' },
              })
            }
            label={
              <>
                {t.name}
                {draft && <span className="chip draft">DRAFT</span>}
              </>
            }
            detail={detail}
            chevron
          >
            <Sparkline test={t} results={list} />
            <span className="best">
              {fmtResult(t, best, false)}
              {isPb && <small> PB</small>}
            </span>
          </Row>
        );
      })}
    </>
  );
}

function fmtShort(s: string | undefined): string {
  if (!s) return '';
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y ?? 2000, (m ?? 1) - 1, d ?? 1).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
  });
}
