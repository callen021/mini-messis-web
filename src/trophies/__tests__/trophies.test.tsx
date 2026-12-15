import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type * as Api from '../api';
import { type Achievement, type GameAward, recentTrophies, type Trophy } from '../api';
import { GameAwards } from '../GameAwards';
import { TrophyCabinet } from '../TrophyCabinet';

const badge = (key: string, name: string, o: Partial<Achievement> = {}): Achievement => ({
  key,
  name,
  sport: 'soccer',
  category: 'game',
  description: `${name} description.`,
  qualification: `${name} rule`,
  award_type: 'automatic',
  repeatable: false,
  permanent: false,
  image: `${key.replace(/_/g, '-')}.png`,
  sort_order: 0,
  created_at: '2026-12-15T00:00:00Z',
  ...o,
});
const BADGES: Achievement[] = [
  badge('first_goal', 'First Goal', { sort_order: 10 }),
  badge('goal', 'Goal', { sort_order: 20, repeatable: true }),
  badge('hat_trick', 'Hat Trick', { sort_order: 30, repeatable: true }),
  badge('golden_glove', 'Golden Glove', { sort_order: 70, repeatable: true, award_type: 'coach' }),
  badge('the_wall', 'The Wall', { sort_order: 80, repeatable: true, award_type: 'coach' }),
  badge('getting_started', 'Getting Started', { sort_order: 100, category: 'training' }),
  badge('on_fire', 'On Fire', { sort_order: 110, category: 'training', permanent: true }),
];
const trophy = (key: string, times: number, last: string, first = last): Trophy => ({
  key,
  times,
  firstEarnedOn: first,
  lastEarnedOn: last,
});

const api = vi.hoisted(() => ({
  trophies: [] as unknown[],
  awards: [] as unknown[],
  set: vi.fn(),
}));
vi.mock('../api', async () => {
  const actual = await vi.importActual<typeof Api>('../api');
  return {
    ...actual,
    useAchievements: () => ({ data: BADGES, isPending: false, isError: false }),
    useTrophies: () => ({ data: api.trophies, isPending: false, isError: false }),
    useGameAwards: () => ({ data: api.awards, isPending: false, isError: false }),
    useSetGameAward: () => ({ mutate: api.set, isPending: false }),
  };
});
vi.mock('@/teams/TeamContext', () => ({ useCurrentTeam: () => ({ sport: 'soccer' }) }));
vi.mock('@/components/Toast', () => ({ useToast: () => vi.fn() }));

const cabinet = () =>
  render(
    <MemoryRouter>
      <TrophyCabinet playerId="p1" playerName="Sam" from={{ to: '/home', label: 'Sam' }} />
    </MemoryRouter>,
  );

describe('the most recent badges (D144)', () => {
  it('orders by the day last earned, newest first, and keeps the cabinet’s order on a tie', () => {
    const list = recentTrophies(
      [
        trophy('getting_started', 1, '2026-11-20'),
        trophy('goal', 4, '2026-12-05', '2026-11-01'),
        trophy('first_goal', 1, '2026-11-01'),
        trophy('hat_trick', 1, '2026-12-05'),
      ],
      BADGES,
      3,
    );
    expect(list.map((x) => x.achievement.key)).toEqual(['goal', 'hat_trick', 'getting_started']);
  });
  it('leaves out a badge that is no longer defined', () => {
    expect(recentTrophies([trophy('retired', 1, '2026-12-01')], BADGES, 5)).toEqual([]);
  });
});

describe('the Trophy Cabinet (D144)', () => {
  beforeEach(() => {
    api.trophies = [];
    api.set.mockReset();
  });

  it('shows at most five badges, the latest first, with a count on a repeat, and View All', () => {
    api.trophies = [
      trophy('first_goal', 1, '2026-11-01'),
      trophy('goal', 4, '2026-12-05', '2026-11-01'),
      trophy('hat_trick', 1, '2026-12-05'),
      trophy('golden_glove', 2, '2026-12-06'),
      trophy('getting_started', 1, '2026-11-20'),
      trophy('on_fire', 1, '2026-11-27'),
    ];
    cabinet();
    expect(screen.getByText('Trophies · 6')).toBeInTheDocument();
    const badges = screen.getAllByRole('button');
    expect(badges.map((b) => b.getAttribute('aria-label'))).toEqual([
      'Golden Glove, earned 2 times',
      'Goal, earned 4 times',
      'Hat Trick',
      'On Fire',
      'Getting Started',
    ]);
    expect(badges[1]).toHaveTextContent('×4');
    expect(badges[2]).not.toHaveTextContent('×');
    expect(within(badges[0] as HTMLElement).getByRole('presentation', { hidden: true })).toHaveAttribute(
      'src',
      expect.stringContaining('badges/small/golden-glove.png'),
    );
    expect(screen.getByRole('link', { name: 'View all of Sam’s trophies' })).toHaveAttribute(
      'href',
      '/players/p1/trophies',
    );
  });

  it('opens a badge’s detail: the large art, how it is earned, the dates and the count', async () => {
    api.trophies = [trophy('goal', 4, '2026-12-05', '2026-11-01')];
    cabinet();
    await userEvent.click(screen.getByRole('button', { name: 'Goal, earned 4 times' }));
    const sheet = screen.getByRole('dialog', { name: 'Goal' });
    expect(sheet.querySelector('img')).toHaveAttribute('src', expect.stringMatching(/badges\/goal\.png$/));
    expect(within(sheet).getByText('Goal description.')).toBeInTheDocument();
    expect(within(sheet).getByText('Goal rule')).toBeInTheDocument();
    expect(within(sheet).getByText('Last earned')).toBeInTheDocument();
    expect(within(sheet).getByText('First earned')).toBeInTheDocument();
    expect(within(sheet).getByText('Times earned').nextElementSibling).toHaveTextContent('4');
  });

  it('says so when nothing is earned yet, and still offers View All', () => {
    cabinet();
    expect(screen.getByText(/No trophies yet/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'View all of Sam’s trophies' })).toBeInTheDocument();
  });
});

describe('coach awards on a game (D144)', () => {
  const players = [
    { id: 'p1', first_name: 'Sam', jersey_number: '7' },
    { id: 'p2', first_name: 'Lee', jersey_number: null },
  ] as never;
  beforeEach(() => {
    api.awards = [{ player_id: 'p1', achievement_key: 'golden_glove' }] satisfies GameAward[];
    api.set.mockReset();
  });

  it('lists only the awards a coach gives, with who has each for this game', () => {
    render(<GameAwards gameId="g1" players={players} />);
    expect(screen.getByRole('button', { name: /Golden Glove/ })).toHaveTextContent('Sam');
    expect(screen.getByRole('button', { name: /The Wall/ })).toHaveTextContent('Not given for this game');
    expect(screen.queryByRole('button', { name: /Hat Trick/ })).toBeNull();
  });

  it('gives an award to a player, and takes it back from one who has it', async () => {
    render(<GameAwards gameId="g1" players={players} />);
    await userEvent.click(screen.getByRole('button', { name: /Golden Glove/ }));
    const sheet = screen.getByRole('dialog', { name: 'Give Golden Glove' });
    expect(within(sheet).getByRole('button', { name: /Sam/ })).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(within(sheet).getByRole('button', { name: /Lee/ }));
    expect(api.set).toHaveBeenLastCalledWith(
      { playerId: 'p2', key: 'golden_glove', on: true },
      expect.anything(),
    );
    await userEvent.click(within(sheet).getByRole('button', { name: /Sam/ }));
    expect(api.set).toHaveBeenLastCalledWith(
      { playerId: 'p1', key: 'golden_glove', on: false },
      expect.anything(),
    );
  });
});
