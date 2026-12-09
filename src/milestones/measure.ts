import { courseSections } from '@/content/course';
import { skills } from '@/content/skills';
import { PUZZLE_LEVELS } from '@/content/types';
import { wonPositionById } from '@/content/won-positions';
import { bestStars, sectionFinished } from '@/course/path';
import { type MilestoneValues } from '@/milestones/milestones';
import { wonPositionIds } from '@/play/position-wins';
import { practiceDates } from '@/progress/activity';
import { type SavedProgress } from '@/progress/types';
import { availableRungs, skillMastered } from '@/skills/ladder';
import { SPRINT_MODES } from '@/sprint/sprint';
import { bestActivityStreak } from '@/utils/date-key';
import { bestScore } from '@/vision/coordinates';
import { PROVISIONAL_PUZZLES } from '@/workout/rating';

export type MilestoneSources = Pick<
  SavedProgress,
  | 'attempts'
  | 'completions'
  | 'lessonProgress'
  | 'rating'
  | 'courseProgress'
  | 'gameResults'
  | 'sprintRuns'
  | 'sprintBests'
  | 'positionWins'
  | 'routeRuns'
  | 'visionScores'
  | 'skillProgress'
>;

const TIMED_MODES = SPRINT_MODES.filter((option) => option.ms !== null).map(
  (option) => option.mode,
);

/** Most skills mastered at any one level, since mastery is kept per level. */
function mostSkillsMastered(skillProgress: SavedProgress['skillProgress']) {
  return Math.max(
    0,
    ...PUZZLE_LEVELS.filter((level) => skillProgress[level]).map(
      (level) =>
        skills.filter((skill) =>
          skillMastered(skillProgress[level]?.[skill.id], availableRungs(skill.id, level)),
        ).length,
    ),
  );
}

export function milestoneValues(progress: MilestoneSources): MilestoneValues {
  const courseBest = bestStars(progress.courseProgress.results);
  const wins = progress.gameResults.filter((record) => record.outcome === 'win');
  return {
    'puzzles-solved': progress.attempts.filter((attempt) => attempt.independent).length,
    streak: bestActivityStreak(
      practiceDates({
        completions: progress.completions,
        lessons: progress.lessonProgress.attempts,
        courseResults: progress.courseProgress.results,
        gameResults: progress.gameResults,
        sprintRuns: progress.sprintRuns,
        positionWins: progress.positionWins,
      }),
    ),
    // Counts only once the rating has settled, so a level picked at the start earns nothing.
    'puzzle-rating':
      progress.rating && progress.rating.rated >= PROVISIONAL_PUZZLES ? progress.rating.value : 0,
    'learn-course': courseSections.filter((section) => sectionFinished(section.id, courseBest))
      .length,
    'computer-wins': Math.max(0, ...wins.map((record) => record.strength)),
    sprint: Math.max(0, ...TIMED_MODES.map((mode) => progress.sprintBests[mode] ?? 0)),
    'finish-the-win': [...wonPositionIds(progress.positionWins)].filter((id) => wonPositionById[id])
      .length,
    'daily-challenge': progress.routeRuns.length,
    'square-trainer': bestScore(progress.visionScores) ?? 0,
    skills: mostSkillsMastered(progress.skillProgress),
  };
}
