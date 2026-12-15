import { LIBRARY_SPORTS } from '@/library/types';

export type TrainingTab = 'drills' | 'tests' | 'leaderboard' | 'library';

export const TAB_LABEL: Record<TrainingTab, string> = {
  drills: 'Daily Drills',
  tests: 'Skill Tests',
  leaderboard: 'Leaderboard',
  library: 'Library',
};

/**
 * The sections of the Training tab for this viewer (D135). Skill Tests exist for every sport;
 * Daily Drills and the Library only where the sport has them, and Daily Drills only for a child
 * whose link a coach confirmed. The Team Leaderboard (D144) is for soccer: coaches and assistant
 * coaches, with or without a child on the team, and parents with a confirmed child on it.
 */
export function trainingTabs(
  sport: string,
  hasConfirmedChild: boolean,
  seesLeaderboard = false,
): TrainingTab[] {
  const tabs: TrainingTab[] = [];
  if (sport === 'soccer' && hasConfirmedChild) tabs.push('drills');
  tabs.push('tests');
  if (sport === 'soccer' && seesLeaderboard) tabs.push('leaderboard');
  if (LIBRARY_SPORTS.includes(sport)) tabs.push('library');
  return tabs;
}
