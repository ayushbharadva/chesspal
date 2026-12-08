import { type CourseResult } from '@/course/path';
import { countsAsPractice, type GameRecord } from '@/play/records';
import { type Completion, type LessonAttempt } from '@/progress/types';

export function practiceDates(
  completions: Completion[],
  lessons: LessonAttempt[],
  courseResults: CourseResult[] = [],
  gameResults: GameRecord[] = [],
) {
  const games = gameResults.filter(countsAsPractice);
  return [
    ...new Set(
      [...completions, ...lessons, ...courseResults, ...games].map((item) => item.dateKey),
    ),
  ].sort();
}
