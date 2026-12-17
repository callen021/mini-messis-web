import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type * as Api from '../api';
import { type Achievement, type GameAward, recentTrophies, type Trophy } from '../api';
import { GameAwards } from '../GameAwards';
import { PracticeAwards } from '../PracticeAwards';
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
  badge('practice_mvp', 'Practice MVP', {
    sort_order: 95,
    repeatable: true,
    award_type: 'coach',
    category: 'practice',
  }),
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
  practiceAwards: [] as unknown[],
  counts: [] as unknown[],
  setPractice: vi.fn(),
  roster: [] as unknown[],
  rsvps: [] as unknown[],
}));
vi.mock('../api', async () => {
  const actual = await vi.importActual<typeof Api>('../api');
  return {
    ...actual,
    useAchievements: () => ({ data: BADGES, isPending: false, isError: false }),
    useTrophies: () => ({ data: api.trophies, isPending: false, isError: false }),
    useGameAwards: () => ({ data: api.awards, isPending: false, isError: false }),
    useSetGameAward: () => ({ mutate: api.set, isPending: false }),
    usePracticeAwards: () => ({ data: api.practiceAwards, isPending: false }),
    useAwardCounts: () => ({ data: api.counts, isPending: false }),
    useSetPracticeAward: () => ({ mutate: api.setPractice, isPending: false }),
  };
});
vi.mock('@/teams/api', () => ({ usePlayers: () => ({ data: api.roster, isPending: false }) }));
vi.mock('@/rsvp/api', () => ({ useRsvps: () => ({ data: api.rsvps, isPending: false }) }));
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
    // Practice MVP belongs to a practice (D149)
    expect(screen.queryByRole('button', { name: /Practice MVP/ })).toBeNull();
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

describe('Practice MVP on a practice (D149)', () => {
  const mvp = (player_id: string): GameAward => ({ player_id, achievement_key: 'practice_mvp' });
  beforeEach(() => {
    api.roster = [
      { id: 'p1', first_name: 'Sam', jersey_number: '7' },
      { id: 'p2', first_name: 'Lee', jersey_number: null },
      { id: 'p3', first_name: 'Kit', jersey_number: '3' },
      { id: 'p4', first_name: 'Max', jersey_number: null },
    ];
    // Kit is out for this practice; Max is out for another one
    api.rsvps = [
      { practice_id: 'pr1', game_id: null, player_id: 'p3', status: 'out' },
      { practice_id: 'pr2', game_id: null, player_id: 'p4', status: 'out' },
      { practice_id: 'pr1', game_id: null, player_id: 'p2', status: 'going' },
    ];
    api.practiceAwards = [mvp('p1')];
    api.counts = [mvp('p1'), mvp('p1'), mvp('p1'), mvp('p4')];
    api.setPractice.mockReset();
  });

  it('shows only Practice MVP, with who has it for this practice', () => {
    render(<PracticeAwards practiceId="pr1" cancelled={false} />);
    expect(screen.getByRole('button', { name: /Practice MVP/ })).toHaveTextContent('Sam');
    expect(screen.queryByRole('button', { name: /Golden Glove/ })).toBeNull();
    api.practiceAwards = [];
    render(<PracticeAwards practiceId="pr1" cancelled={false} />);
    expect(screen.getAllByRole('button', { name: /Practice MVP/ })[1]).toHaveTextContent(
      'Not given for this practice',
    );
  });

  it('offers every player not marked Out for this practice, each with their count so far', async () => {
    render(<PracticeAwards practiceId="pr1" cancelled={false} />);
    await userEvent.click(screen.getByRole('button', { name: /Practice MVP/ }));
    const sheet = screen.getByRole('dialog', { name: 'Give Practice MVP' });
    const names = within(sheet)
      .getAllByRole('button', { pressed: undefined })
      .map((b) => b.getAttribute('aria-label'))
      .filter(Boolean);
    expect(names).toEqual(['Sam, 3 so far', 'Lee, 0 so far', 'Max, 1 so far']);
    expect(within(sheet).queryByRole('button', { name: /Kit/ })).toBeNull();
    expect(within(sheet).getByRole('button', { name: /Sam/ })).toHaveTextContent('×3');
    expect(within(sheet).getByRole('button', { name: /Sam/ })).toHaveAttribute('aria-pressed', 'true');
  });

  it('gives it to more than one player, and takes it back', async () => {
    render(<PracticeAwards practiceId="pr1" cancelled={false} />);
    await userEvent.click(screen.getByRole('button', { name: /Practice MVP/ }));
    const sheet = screen.getByRole('dialog', { name: 'Give Practice MVP' });
    await userEvent.click(within(sheet).getByRole('button', { name: /Lee/ }));
    expect(api.setPractice).toHaveBeenLastCalledWith(
      { playerId: 'p2', key: 'practice_mvp', on: true },
      expect.anything(),
    );
    await userEvent.click(within(sheet).getByRole('button', { name: /Max/ }));
    expect(api.setPractice).toHaveBeenLastCalledWith(
      { playerId: 'p4', key: 'practice_mvp', on: true },
      expect.anything(),
    );
    await userEvent.click(within(sheet).getByRole('button', { name: /Sam/ }));
    expect(api.setPractice).toHaveBeenLastCalledWith(
      { playerId: 'p1', key: 'practice_mvp', on: false },
      expect.anything(),
    );
  });

  it('a holder marked Out afterwards, or gone from the roster, is still listed to take it back', async () => {
    api.practiceAwards = [mvp('p3'), mvp('gone')];
    render(<PracticeAwards practiceId="pr1" cancelled={false} />);
    expect(screen.getByRole('button', { name: /Practice MVP/ })).toHaveTextContent('Kit, Removed player');
    await userEvent.click(screen.getByRole('button', { name: /Practice MVP/ }));
    const sheet = screen.getByRole('dialog', { name: 'Give Practice MVP' });
    expect(within(sheet).getByRole('button', { name: /Kit/ })).toHaveAttribute('aria-pressed', 'true');
    expect(within(sheet).getByRole('button', { name: /Removed player/ })).toBeInTheDocument();
  });

  it('a cancelled practice: nothing, unless an award is still there to take back', async () => {
    api.practiceAwards = [];
    const none = render(<PracticeAwards practiceId="pr1" cancelled />);
    expect(screen.queryByText('Awards')).toBeNull();
    none.unmount();
    api.practiceAwards = [mvp('p1')];
    render(<PracticeAwards practiceId="pr1" cancelled />);
    await userEvent.click(screen.getByRole('button', { name: /Practice MVP/ }));
    const sheet = screen.getByRole('dialog', { name: 'Give Practice MVP' });
    expect(within(sheet).getAllByRole('button', { pressed: true })).toHaveLength(1);
    expect(within(sheet).queryByRole('button', { name: /Lee/ })).toBeNull();
  });
});
