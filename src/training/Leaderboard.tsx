import { useState } from 'react';
import { Footer, Group, Section } from '@/components/List';
import { Segmented } from '@/components/Segmented';
import { cn } from '@/lib/cn';
import { errorMessage } from '@/lib/supabase';
import {
  type LeaderboardPeriod,
  type LeaderboardSort,
  medalFor,
  nameList,
  periodLabel,
  sortLeaderboard,
  useLeaderboard,
} from './leaderboardData';

const MEDAL = { gold: '🥇', silver: '🥈', bronze: '🥉' } as const;
const MEDAL_NAME = { gold: 'Gold', silver: 'Silver', bronze: 'Bronze' } as const;

/**
 * The Team Leaderboard (D144): everyone on the roster by at-home drills this week or this month,
 * with their streak, and last period's Training Champion on top. One point per drill attempt, so
 * it ranks effort. A parent's own child is highlighted where they stand.
 */
export function Leaderboard({ teamId }: { teamId: string }) {
  const [period, setPeriod] = useState<LeaderboardPeriod>('week');
  const [sort, setSort] = useState<LeaderboardSort>('drills');
  const board = useLeaderboard(teamId, period);
  const unit = period === 'week' ? 'week' : 'month';

  const head = (key: LeaderboardSort, label: string) => (
    <span className="lbnum" role="columnheader" aria-sort={sort === key ? 'descending' : 'none'}>
      <button
        type="button"
        className={cn('lbsort', sort === key && 'on')}
        aria-label={`Sort by ${key === 'drills' ? 'drills' : 'streak'}`}
        onClick={() => setSort(key)}
      >
        {label}
        <span aria-hidden="true">{sort === key ? ' ▾' : ''}</span>
      </button>
    </span>
  );

  return (
    <div className="leaderboard">
      <Segmented<LeaderboardPeriod>
        wide
        label="Leaderboard period"
        value={period}
        onChange={setPeriod}
        options={[
          { value: 'week', label: 'Weekly' },
          { value: 'month', label: 'Monthly' },
        ]}
      />
      {board.isPending ? (
        <Group>
          <div className="empty">Loading…</div>
        </Group>
      ) : board.isError ? (
        <Group>
          <div className="empty" role="alert">
            {errorMessage(board.error)}
          </div>
        </Group>
      ) : (
        <>
          <div className="champcard" role="status">
            <span className="cup" aria-hidden="true">
              🏆
            </span>
            <p>
              <small>
                Last {unit}’s Training Champion{board.data.previous.champions.length > 1 ? 's' : ''} ·{' '}
                {periodLabel(period, board.data.previous.starts_on, board.data.previous.ends_on)}
              </small>
              {board.data.previous.champions.length > 0 ? (
                <>
                  <b>{nameList(board.data.previous.champions.map((c) => c.name))}</b>
                  <span>
                    {board.data.previous.champions[0]?.drills}{' '}
                    {board.data.previous.champions[0]?.drills === 1 ? 'drill' : 'drills'}
                    {board.data.previous.champions.length > 1 ? ' each' : ''}
                  </span>
                </>
              ) : (
                <span>
                  Nobody did a drill last {unit}. This {unit} is wide open.
                </span>
              )}
            </p>
          </div>

          <Section>
            This {unit} · {periodLabel(period, board.data.starts_on, board.data.ends_on)}
          </Section>
          <div className="group lbtable" role="table" aria-label={`Team leaderboard, this ${unit}`}>
            <div className="prow lbhead" role="row">
              <span className="rank" role="columnheader">
                #
              </span>
              <span className="pname" role="columnheader">
                Player
              </span>
              {head('drills', 'Drills')}
              {head('streak', 'Streak')}
            </div>
            {sortLeaderboard(board.data.rows, sort).map((r) => {
              const medal = medalFor(r);
              return (
                <div key={r.player_id} className={cn('prow', r.mine && 'mine')} role="row">
                  <span className="rank" role="cell">
                    {medal ? (
                      <span className="medal" role="img" aria-label={`${MEDAL_NAME[medal]}, place ${r.rank}`}>
                        {MEDAL[medal]}
                      </span>
                    ) : r.drills > 0 ? (
                      r.rank
                    ) : (
                      // nobody is "first" on nothing: a place starts with the first drill
                      <span aria-label="No drills yet">–</span>
                    )}
                  </span>
                  <span className="pname" role="cell">
                    {r.name}
                    {r.mine && <small>Your player</small>}
                  </span>
                  <span className={cn('lbnum', r.drills > 0 && 'hot')} role="cell">
                    {r.drills}
                  </span>
                  <span className="lbnum streak" role="cell" aria-label={`${r.streak}-day streak`}>
                    <span className={cn('flame', r.streak === 0 && 'cold')} aria-hidden="true">
                      🔥
                    </span>
                    {r.streak}
                  </span>
                </div>
              );
            })}
            {board.data.rows.length === 0 && <div className="empty">No players on the roster yet.</div>}
          </div>
          <Footer>
            Every drill attempt at home is one point, whichever drill and level, and doing a drill again
            counts again. Weeks run Monday to Sunday. The streak is days in a row and carries on from week to
            week.
          </Footer>
        </>
      )}
    </div>
  );
}
