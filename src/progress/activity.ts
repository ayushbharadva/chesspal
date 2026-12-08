import { type CourseResult } from '@/course/path';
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
}

export function practiceDates({
  completions = [],
  lessons = [],
  courseResults = [],
  gameResults = [],
  sprintRuns = [],
}: PracticeSources) {
  return [
    ...new Set(
      [
        ...completions,
        ...lessons,
        ...courseResults,
        ...gameResults.filter(countsAsPractice),
        ...sprintRuns.filter(sprintCountsAsPractice),
      ].map((item) => item.dateKey),
    ),
  ].sort();
}
