import { router } from 'expo-router';
import { useEffect } from 'react';

import { useLocalDate } from '@/hooks/use-local-date';
import { encodeEarned } from '@/milestones/milestones';
import { practiceDates } from '@/progress/activity';
import { useProgressStore } from '@/progress/store';

/**
 * After finished practice: saves new milestones, then opens the streak screen once a day and the
 * new milestone screen when one was earned. With both, the streak screen leads to the milestones.
 */
export function useCelebrations(finished: boolean) {
  const today = useLocalDate();
  useEffect(() => {
    if (!finished) return;
    const state = useProgressStore.getState();
    const earned = encodeEarned(state.awardMilestones(today));
    const dates = practiceDates({
      completions: state.completions,
      lessons: state.lessonProgress.attempts,
      courseResults: state.courseProgress.results,
      gameResults: state.gameResults,
      sprintRuns: state.sprintRuns,
      positionWins: state.positionWins,
    });
    if (state.streakShownOn !== today && dates.includes(today)) {
      state.markStreakShown(today);
      router.push({
        pathname: '/streak',
        params: earned ? { celebrate: '1', milestones: earned } : { celebrate: '1' },
      });
    } else if (earned) router.push({ pathname: '/new-milestone', params: { earned } });
  }, [finished, today]);
}
