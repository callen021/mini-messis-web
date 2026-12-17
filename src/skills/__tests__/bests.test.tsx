import { render, renderHook, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useSkillBestRows } from '../bests';
import { type SkillResult, type SkillTest } from '../defaults';
import { SkillsBests } from '../SkillsBests';

let tests: SkillTest[] = [];
let results: SkillResult[] = [];

vi.mock('@/teams/TeamContext', () => ({ useCurrentTeam: () => ({ teamId: 't1', sport: 'soccer' }) }));
vi.mock('../api', () => ({
  useSkillTests: () => ({ data: tests, isPending: false }),
  useSkillResults: () => ({ data: results, isPending: false }),
}));

const test = (id: string, name: string, is_active = true) =>
  ({
    id,
    team_id: 't1',
    key: id,
    name,
    metric: 'count',
    unit: 'reps',
    has_sides: false,
    higher_is_better: true,
    attempts: 1,
    is_active,
    sort_order: 0,
  }) as unknown as SkillTest;
const result = (id: string, testId: string, value: number, source: 'coach' | 'home', day: string) =>
  ({
    id,
    skill_test_id: testId,
    player_id: 'p1',
    value,
    side: null,
    attempts: null,
    source,
    tested_on: day,
    created_at: `${day}T10:00:00Z`,
  }) as unknown as SkillResult;

const names = () => Array.from(document.querySelectorAll('.row .lbl')).map((n) => n.firstChild?.textContent);

describe('skills personal bests (D148)', () => {
  beforeEach(() => {
    tests = [test('a', 'Juggling'), test('b', 'Toe taps'), test('c', 'Sprint'), test('d', 'Hidden', false)];
    results = [
      result('r1', 'a', 5, 'coach', '2026-11-01'),
      result('r2', 'a', 9, 'home', '2026-11-05'),
      result('r3', 'b', 30, 'home', '2026-11-02'),
      result('r4', 'd', 3, 'coach', '2026-11-03'),
    ];
  });

  it('lists every shown test by default, and only those with a result when asked', () => {
    expect(renderHook(() => useSkillBestRows('p1')).result.current.rows.map((r) => r.test.name)).toEqual([
      'Juggling',
      'Toe taps',
      'Sprint',
    ]);
    const only = renderHook(() => useSkillBestRows('p1', true)).result.current.rows;
    expect(only.map((r) => r.test.name)).toEqual(['Juggling', 'Toe taps']);
  });

  it('a result recorded at home counts, and is never mixed into the coach numbers', () => {
    const rows = renderHook(() => useSkillBestRows('p1', true)).result.current.rows;
    expect(rows[0]).toMatchObject({ home: false });
    expect(rows[0]?.results.map((r) => r.id)).toEqual(['r1']); // the Home 9 is left out
    expect(rows[1]).toMatchObject({ home: true });
    expect(rows[1]?.results.map((r) => r.id)).toEqual(['r3']);
  });

  it('no result on any shown test: no rows (a result on a hidden test does not count)', () => {
    results = [result('r4', 'd', 3, 'coach', '2026-11-03')];
    expect(renderHook(() => useSkillBestRows('p1', true)).result.current.rows).toEqual([]);
    results = [];
    expect(renderHook(() => useSkillBestRows('p1', true)).result.current.rows).toEqual([]);
  });

  it('the rows say which numbers come from home', () => {
    render(
      <MemoryRouter>
        <SkillsBests playerId="p1" onlyWithResults />
      </MemoryRouter>,
    );
    expect(names()).toEqual(['Juggling', 'Toe taps']);
    expect(screen.getByText(/^Best 5/)).toBeInTheDocument();
    expect(screen.getByText(/^At home · Best 30/)).toBeInTheDocument();
    expect(screen.queryByText('No results yet')).not.toBeInTheDocument();
  });
});
