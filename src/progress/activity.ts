import { type CourseResult } from '@/course/path';
import { type PositionWin } from '@/play/position-wins';
import { countsAsPractice, type GameRecord } from '@/play/records';
import { type Completion, type LessonAttempt } from '@/progress/types';
import { type SprintRecord, sprintCountsAsPractice } from '@/sprint/records';

/** Everything that can make a day a practice day; leave out what does not apply. */
export interface PracticeSources {
  completions?: readonly Completion[];
  lessons?: readonly LessonAttempt[];
  courseResults?: readonly CourseResult[];
  gameResults?: readonly GameRecord[];
  sprintRuns?: readonly SprintRecord[];
  positionWins?: readonly PositionWin[];
}

export function practiceDates({
  completions = [],
  lessons = [],
  courseResults = [],
  gameResults = [],
  sprintRuns = [],
  positionWins = [],
}: PracticeSources) {
  return [
    ...new Set(
      [
        ...completions,
        ...lessons,
        ...courseResults,
        ...gameResults.filter(countsAsPractice),
        ...sprintRuns.filter(sprintCountsAsPractice),
        ...positionWins,
      ].map((item) => item.dateKey),
    ),
  ].sort();
}
