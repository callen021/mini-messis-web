import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Leaderboard } from '../Leaderboard';
import type * as Data from '../leaderboardData';
import {
  type Leaderboard as Board,
  type LeaderboardRow,
  medalFor,
  nameList,
  periodLabel,
  sortLeaderboard,
} from '../leaderboardData';
import { trainingTabs } from '../tabs';

const row = (o: Partial<LeaderboardRow>): LeaderboardRow => ({
  player_id: 'p',
  name: 'Player',
  drills: 0,
  rank: 1,
  streak: 0,
  mine: false,
  ...o,
});
const ROWS: LeaderboardRow[] = [
  row({ player_id: 'a', name: 'Ada', drills: 9, rank: 1, streak: 2 }),
  row({ player_id: 'b', name: 'Ben', drills: 4, rank: 2, streak: 12, mine: true }),
  row({ player_id: 'c', name: 'Cy', drills: 4, rank: 2, streak: 0 }),
  row({ player_id: 'd', name: 'Di', drills: 1, rank: 4, streak: 5 }),
  row({ player_id: 'e', name: 'Eli', drills: 0, rank: 5, streak: 0 }),
];
const board = (o: Partial<Board> = {}): Board => ({
  period: 'week',
  today: '2026-12-16',
  starts_on: '2026-12-14',
  ends_on: '2026-12-20',
  previous: {
    starts_on: '2026-12-07',
    ends_on: '2026-12-13',
    champions: [{ player_id: 'a', name: 'Ada', drills: 11 }],
  },
  rows: ROWS,
  ...o,
});

const api = vi.hoisted(() => ({
  asked: [] as string[],
  result: null as unknown,
}));
vi.mock('../leaderboardData', async () => {
  const actual = await vi.importActual<typeof Data>('../leaderboardData');
  return {
    ...actual,
    useLeaderboard: (_team: string, period: string) => {
      api.asked.push(period);
      return api.result;
    },
  };
});

const names = () =>
  screen
    .getAllByRole('row')
    .slice(1)
    .map((r) => within(r).getAllByRole('cell')[1]?.textContent?.replace('Your player', ''));

describe('the leaderboard’s order, medals and labels (D144)', () => {
  it('sorts by drills, most first, then by streak, then by name', () => {
    expect(sortLeaderboard(ROWS, 'drills').map((r) => r.name)).toEqual(['Ada', 'Ben', 'Cy', 'Di', 'Eli']);
  });
  it('sorts by streak when asked, drills breaking a tie', () => {
    expect(sortLeaderboard(ROWS, 'streak').map((r) => r.name)).toEqual(['Ben', 'Di', 'Ada', 'Cy', 'Eli']);
  });
  it('gives gold, silver and bronze to the top three places, and nothing for zero drills', () => {
    expect(medalFor({ rank: 1, drills: 3 })).toBe('gold');
    expect(medalFor({ rank: 2, drills: 2 })).toBe('silver');
    expect(medalFor({ rank: 3, drills: 1 })).toBe('bronze');
    expect(medalFor({ rank: 4, drills: 1 })).toBeNull();
    expect(medalFor({ rank: 1, drills: 0 })).toBeNull();
  });
  it('names a week by its days and a month by its name', () => {
    expect(periodLabel('week', '2026-12-07', '2026-12-13')).toBe('Dec 7 – 13');
    expect(periodLabel('week', '2026-11-30', '2026-12-06')).toBe('Nov 30 – Dec 6');
    expect(periodLabel('month', '2026-11-01', '2026-11-30')).toBe('November');
  });
  it('lists tied champions in one line', () => {
    expect(nameList(['Ada'])).toBe('Ada');
    expect(nameList(['Ada', 'Ben'])).toBe('Ada and Ben');
    expect(nameList(['Ada', 'Ben', 'Cy'])).toBe('Ada, Ben and Cy');
  });
});

describe('who gets the Leaderboard section of Training (D144)', () => {
  it('soccer staff and parents with a confirmed child, between Skill Tests and the Library', () => {
    expect(trainingTabs('soccer', true, true)).toEqual(['drills', 'tests', 'leaderboard', 'library']);
  });
  it('a coach with no child on the team has it without Daily Drills', () => {
    expect(trainingTabs('soccer', false, true)).toEqual(['tests', 'leaderboard', 'library']);
  });
  it('nobody else, and no other sport', () => {
    expect(trainingTabs('soccer', false, false)).toEqual(['tests', 'library']);
    expect(trainingTabs('basketball', true, true)).toEqual(['tests']);
    expect(trainingTabs('hockey', false, true)).toEqual(['tests']);
  });
});

describe('the Team Leaderboard (D144)', () => {
  beforeEach(() => {
    api.asked = [];
    api.result = { data: board(), isPending: false, isError: false };
  });

  it('opens on the week, lists everyone by drills and shows last week’s champion', () => {
    render(<Leaderboard teamId="team" />);
    expect(api.asked.at(-1)).toBe('week');
    expect(screen.getByRole('radio', { name: 'Weekly' })).toBeChecked();
    expect(names()).toEqual(['Ada', 'Ben', 'Cy', 'Di', 'Eli']);
    const champion = screen.getByRole('status');
    expect(champion).toHaveTextContent('Last week’s Training Champion · Dec 7 – 13');
    expect(champion).toHaveTextContent('Ada');
    expect(champion).toHaveTextContent('11 drills');
  });

  it('marks the top three, shows zeros, and highlights my child where they stand', () => {
    render(<Leaderboard teamId="team" />);
    const rows = screen.getAllByRole('row').slice(1);
    expect(within(rows[0] as HTMLElement).getByRole('img', { name: 'Gold, place 1' })).toBeInTheDocument();
    expect(within(rows[1] as HTMLElement).getByRole('img', { name: 'Silver, place 2' })).toBeInTheDocument();
    expect(within(rows[2] as HTMLElement).getByRole('img', { name: 'Silver, place 2' })).toBeInTheDocument();
    expect(within(rows[3] as HTMLElement).queryByRole('img')).toBeNull();
    // no place until the first drill
    expect(rows[4]).toHaveTextContent('–Eli0');
    expect(within(rows[4] as HTMLElement).getByLabelText('No drills yet')).toBeInTheDocument();
    expect(rows[1]).toHaveClass('mine');
    expect(rows[1]).toHaveTextContent('Your player');
    expect(rows.filter((r) => r.classList.contains('mine'))).toHaveLength(1);
    expect(within(rows[1] as HTMLElement).getByLabelText('12-day streak')).toBeInTheDocument();
  });

  it('sorts by streak or by drills from the column headings', async () => {
    render(<Leaderboard teamId="team" />);
    await userEvent.click(screen.getByRole('button', { name: 'Sort by streak' }));
    expect(names()).toEqual(['Ben', 'Di', 'Ada', 'Cy', 'Eli']);
    await userEvent.click(screen.getByRole('button', { name: 'Sort by drills' }));
    expect(names()).toEqual(['Ada', 'Ben', 'Cy', 'Di', 'Eli']);
  });

  it('asks for the month from the toggle, and names tied champions', async () => {
    render(<Leaderboard teamId="team" />);
    api.result = {
      data: board({
        period: 'month',
        starts_on: '2026-12-01',
        ends_on: '2026-12-31',
        previous: {
          starts_on: '2026-11-01',
          ends_on: '2026-11-30',
          champions: [
            { player_id: 'a', name: 'Ada', drills: 30 },
            { player_id: 'b', name: 'Ben', drills: 30 },
          ],
        },
      }),
      isPending: false,
      isError: false,
    };
    await userEvent.click(screen.getByRole('radio', { name: 'Monthly' }));
    expect(api.asked.at(-1)).toBe('month');
    const champion = screen.getByRole('status');
    expect(champion).toHaveTextContent('Last month’s Training Champions · November');
    expect(champion).toHaveTextContent('Ada and Ben');
    expect(champion).toHaveTextContent('30 drills each');
  });

  it('says so when nobody did a drill last period', () => {
    api.result = {
      data: board({ previous: { starts_on: '2026-12-07', ends_on: '2026-12-13', champions: [] } }),
      isPending: false,
      isError: false,
    };
    render(<Leaderboard teamId="team" />);
    expect(screen.getByRole('status')).toHaveTextContent('Nobody did a drill last week');
  });

  it('shows the server’s refusal instead of a table', () => {
    api.result = {
      isPending: false,
      isError: true,
      error: new Error('you cannot see this team’s leaderboard'),
    };
    render(<Leaderboard teamId="team" />);
    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(screen.queryByRole('table')).toBeNull();
  });
});
