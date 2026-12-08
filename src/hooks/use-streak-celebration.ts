import { router } from 'expo-router';
import { useEffect } from 'react';

import { useLocalDate } from '@/hooks/use-local-date';
import { practiceDates } from '@/progress/activity';
import { useProgressStore } from '@/progress/store';

/** Opens the streak screen once a day, the first time finished practice counts toward the streak. */
export function useStreakCelebration(finished: boolean) {
  const today = useLocalDate();
  useEffect(() => {
    if (!finished) return;
    const state = useProgressStore.getState();
    const dates = practiceDates({
      completions: state.completions,
      lessons: state.lessonProgress.attempts,
      courseResults: state.courseProgress.results,
      gameResults: state.gameResults,
      sprintRuns: state.sprintRuns,
      positionWins: state.positionWins,
    });
    if (state.streakShownOn === today || !dates.includes(today)) return;
    state.markStreakShown(today);
    router.push({ pathname: '/streak', params: { celebrate: '1' } });
  }, [finished, today]);
}
