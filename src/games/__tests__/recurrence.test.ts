import { describe, expect, it } from 'vitest';
import { type Practice } from '../practices';
import {
  MAX_SERIES,
  filterSchedule,
  mergeSchedule,
  pastSchedule,
  practiceLine,
  practiceMinutes,
  weekdayOf,
  weeklyDates,
} from '../recurrence';

const practice = (over: Partial<Practice>): Practice => ({
  id: over.id ?? 'p',
  team_id: 't',
  season_id: 's',
  snack_player_id: null,
  snack_flagged: false,
  practice_date: '2026-11-11',
  start_time: '18:30:00',
  end_time: null,
  location: null,
  address: null,
  notes: null,
  status: 'scheduled',
  created_at: '',
  created_by: null,
  updated_at: '',
  updated_by: null,
  ...over,
});

describe('weeklyDates', () => {
  it('expands every Wednesday in a range, inclusive of both ends', () => {
    expect(weeklyDates(3, '2026-11-11', '2026-12-02')).toEqual([
      '2026-11-11',
      '2026-11-18',
      '2026-11-25',
      '2026-12-02',
    ]);
  });
  it('starts at the first matching weekday after the first date', () => {
    expect(weeklyDates(3, '2026-11-09', '2026-11-20')).toEqual(['2026-11-11', '2026-11-18']);
    expect(weekdayOf('2026-11-11')).toBe(3);
  });
  it('is empty for reversed or malformed ranges and bad weekdays', () => {
    expect(weeklyDates(3, '2026-12-02', '2026-11-11')).toEqual([]);
    expect(weeklyDates(3, 'nope', '2026-11-11')).toEqual([]);
    expect(weeklyDates(7, '2026-11-11', '2026-12-11')).toEqual([]);
  });
  it('caps a runaway range', () => {
    expect(weeklyDates(1, '2026-01-05', '2036-01-05')).toHaveLength(MAX_SERIES);
  });
});

describe('schedule merge', () => {
  const games = [
    { id: 'g1', game_date: '2026-11-14', start_time: '09:00:00', status: 'upcoming' as const },
    { id: 'g2', game_date: '2026-11-01', start_time: null, status: 'done' as const },
    { id: 'g3', game_date: '2026-11-11', start_time: '17:00:00', status: 'upcoming' as const },
  ];
  const practices = [
    practice({ id: 'p1', practice_date: '2026-11-11', start_time: '18:30:00' }),
    practice({ id: 'p2', practice_date: '2026-11-04', start_time: '18:30:00' }),
    practice({ id: 'p3', practice_date: '2026-11-18', status: 'cancelled' }),
    practice({ id: 'p4', practice_date: '2026-11-11', start_time: null }),
  ];

  it('interleaves upcoming games and future practices by date then time; all-day first', () => {
    const items = mergeSchedule(games, practices, '2026-11-09');
    expect(items.map((i) => (i.kind === 'game' ? i.game.id : i.practice.id))).toEqual([
      'p4',
      'g3',
      'p1',
      'g1',
      'p3',
    ]);
  });
  it('keeps a cancelled practice on the schedule and drops completed games and past practices', () => {
    const items = mergeSchedule(games, practices, '2026-11-09');
    expect(items.some((i) => i.kind === 'practice' && i.practice.status === 'cancelled')).toBe(true);
    expect(items.some((i) => i.kind === 'game' && i.game.id === 'g2')).toBe(false);
    expect(items.some((i) => i.kind === 'practice' && i.practice.id === 'p2')).toBe(false);
  });
  it('the segment filter keeps order, and cancelled practices stay in All and Practices', () => {
    const items = mergeSchedule(games, practices, '2026-11-09');
    const ids = (list: typeof items) => list.map((i) => (i.kind === 'game' ? i.game.id : i.practice.id));
    expect(ids(filterSchedule(items, 'all'))).toEqual(['p4', 'g3', 'p1', 'g1', 'p3']);
    expect(ids(filterSchedule(items, 'games'))).toEqual(['g3', 'g1']);
    expect(ids(filterSchedule(items, 'practices'))).toEqual(['p4', 'p1', 'p3']);
    expect(
      filterSchedule(items, 'practices').some(
        (i) => i.kind === 'practice' && i.practice.status === 'cancelled',
      ),
    ).toBe(true);
    expect(filterSchedule(items, 'all')).not.toBe(items);
  });
  it('today counts as upcoming', () => {
    expect(mergeSchedule([], [practice({ practice_date: '2026-11-11' })], '2026-11-11')).toHaveLength(1);
  });
});

describe('practice text', () => {
  it('writes date, time range and location', () => {
    const line = practiceLine({
      practice_date: '2026-11-11',
      start_time: '18:30:00',
      end_time: '19:30:00',
      location: 'Field 2',
    });
    expect(line).toMatch(/Nov 11, 2026 · 6:30 PM – 7:30 PM · Field 2$/);
    expect(
      practiceLine({ practice_date: '2026-11-11', start_time: null, end_time: null, location: null }, false),
    ).toBe('Nov 11');
  });
  it('computes the length only when both times exist and the end follows the start', () => {
    expect(practiceMinutes({ start_time: '18:30:00', end_time: '20:00:00' })).toBe(90);
    expect(practiceMinutes({ start_time: '18:30:00', end_time: null })).toBeNull();
    expect(practiceMinutes({ start_time: '18:30:00', end_time: '18:00:00' })).toBeNull();
  });
});

describe('Schedule → Past (D149)', () => {
  const games = [
    {
      id: 'g1',
      game_date: '2026-11-14',
      start_time: '09:00:00',
      status: 'upcoming' as const,
      season_id: 's2',
    },
    { id: 'g2', game_date: '2026-11-01', start_time: null, status: 'done' as const, season_id: 's2' },
    { id: 'g3', game_date: '2026-11-07', start_time: '10:00:00', status: 'done' as const, season_id: 's2' },
    { id: 'g4', game_date: '2026-11-08', start_time: '10:00:00', status: 'live' as const, season_id: 's2' },
    { id: 'g5', game_date: '2026-06-01', start_time: '10:00:00', status: 'done' as const, season_id: 's1' },
  ];
  const practices = [
    practice({ id: 'p1', practice_date: '2026-11-04', start_time: '18:30:00', season_id: 's2' }),
    practice({ id: 'p2', practice_date: '2026-11-07', start_time: '18:30:00', season_id: 's2' }),
    practice({ id: 'p3', practice_date: '2026-11-05', status: 'cancelled', season_id: 's2' }),
    practice({ id: 'p4', practice_date: '2026-11-09', start_time: '08:00:00', season_id: 's2' }),
    practice({ id: 'p5', practice_date: '2026-11-11', season_id: 's2' }),
    practice({ id: 'p6', practice_date: '2026-06-03', season_id: 's1' }),
  ];
  const ids = (list: ReturnType<typeof pastSchedule<(typeof games)[number]>>) =>
    list.map((i) => (i.kind === 'game' ? i.game.id : i.practice.id));

  it('finished games and practices before today, newest first, this season only', () => {
    // same day: the later start first
    expect(ids(pastSchedule(games, practices, '2026-11-09', 's2'))).toEqual(['p2', 'g3', 'p3', 'p1', 'g2']);
  });
  it('leaves today’s practice, upcoming games and the live game to the other list', () => {
    const past = ids(pastSchedule(games, practices, '2026-11-09', 's2'));
    for (const id of ['p4', 'p5', 'g1', 'g4']) expect(past).not.toContain(id);
    // nothing is in both lists, nothing but the live game is in neither
    const upcoming = mergeSchedule(games, practices, '2026-11-09').map((i) =>
      i.kind === 'game' ? i.game.id : i.practice.id,
    );
    expect(upcoming.filter((id) => past.includes(id))).toEqual([]);
  });
  it('keeps a cancelled practice, and the Games | Practices filter applies', () => {
    const past = pastSchedule(games, practices, '2026-11-09', 's2');
    expect(ids(filterSchedule(past, 'games'))).toEqual(['g3', 'g2']);
    expect(ids(filterSchedule(past, 'practices'))).toEqual(['p2', 'p3', 'p1']);
  });
  it('with no season known it lists every season', () => {
    expect(ids(pastSchedule(games, practices, '2026-11-09'))).toContain('g5');
    expect(ids(pastSchedule(games, practices, '2026-11-09'))).toContain('p6');
  });
});
