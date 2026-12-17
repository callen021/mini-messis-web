import { useMemo } from 'react';
import { useCurrentTeam } from '@/teams/TeamContext';
import { useSkillResults, useSkillTests } from './api';
import { type SkillResult, type SkillTest, sortResults, sourceOf } from './defaults';

export interface SkillBestRow {
  test: SkillTest;
  /** The results the row is worked out from, oldest first: Coach results, or Home ones when there is no Coach result. */
  results: SkillResult[];
  /** True when the row shows Home results (D132: the two sources are never combined). */
  home: boolean;
}

/**
 * A player's shown tests with the results each row is built from. Coach results come first, as on
 * every coach screen (D132); a test that only has results recorded at home shows those, labelled.
 * `onlyWithResults` leaves out the tests with no result of either kind (D148).
 */
export function useSkillBestRows(playerId: string, onlyWithResults = false) {
  const { teamId } = useCurrentTeam();
  const tests = useSkillTests(teamId);
  const results = useSkillResults(teamId, [playerId]);
  const rows = useMemo(() => {
    const coach = new Map<string, SkillResult[]>();
    const home = new Map<string, SkillResult[]>();
    for (const r of sortResults(results.data ?? [])) {
      if (r.player_id !== playerId) continue;
      const m = sourceOf(r) === 'home' ? home : coach;
      const list = m.get(r.skill_test_id) ?? [];
      list.push(r);
      m.set(r.skill_test_id, list);
    }
    const out: SkillBestRow[] = [];
    for (const test of tests.data ?? []) {
      if (!test.is_active) continue;
      const c = coach.get(test.id);
      const h = home.get(test.id);
      if (c?.length) out.push({ test, results: c, home: false });
      else if (h?.length) out.push({ test, results: h, home: true });
      else if (!onlyWithResults) out.push({ test, results: [], home: false });
    }
    return out;
  }, [tests.data, results.data, playerId, onlyWithResults]);
  return { rows, isPending: tests.isPending || results.isPending };
}
