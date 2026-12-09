import { courseLessons, courseSections } from '@/content/course';
import { skills } from '@/content/skills';
import { wonPositions } from '@/content/won-positions';
import { type CourseResult } from '@/course/path';
import { milestoneValues } from '@/milestones/measure';
import { type GameRecord } from '@/play/records';
import { type PositionWin } from '@/play/position-wins';
import { type Attempt, type Completion, emptyProgress } from '@/progress/types';
import { availableRungs } from '@/skills/ladder';

function attempt(index: number, independent: boolean): Attempt {
  return {
    id: `attempt-${index}`,
    puzzleId: `puzzle-${index}`,
    independent,
    dateKey: '2026-12-01',
    completedAt: '2026-12-01T10:00:00Z',
  };
}
function round(day: string): Completion {
  return { id: day, dateKey: day, total: 5, independent: 3, mode: 'daily' };
}
function game(outcome: GameRecord['outcome'], strength: GameRecord['strength']): GameRecord {
  return {
    id: `${outcome}-${strength}`,
    strength,
    playerColor: 'w',
    outcome,
    reason: outcome === 'draw' ? 'stalemate' : 'checkmate',
    playerMoves: 20,
    undos: 0,
    dateKey: '2026-12-01',
    finishedAt: '2026-12-01T10:00:00Z',
  };
}
function positionWin(id: string, positionId: string): PositionWin {
  return { id, positionId, dateKey: '2026-12-01', finishedAt: '2026-12-01T10:00:00Z' };
}
function lessonsDone(sectionId: string): CourseResult[] {
  return courseLessons
    .filter((entry) => entry.section.id === sectionId)
    .map((entry) => ({
      id: entry.lesson.id,
      lessonId: entry.lesson.id,
      stars: 1,
      dateKey: '2026-12-01',
      completedAt: '2026-12-01T10:00:00Z',
    }));
}

describe('milestone measures', () => {
  it('measures nothing on a new save', () => {
    expect(Object.values(milestoneValues(emptyProgress()))).toEqual(Array(10).fill(0));
  });

  it('counts puzzles solved without help and the best streak ever', () => {
    const values = milestoneValues({
      ...emptyProgress(),
      attempts: [attempt(1, true), attempt(2, false), attempt(3, true)],
      completions: ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-05'].map(round),
    });
    expect(values['puzzles-solved']).toBe(2);
    expect(values.streak).toBe(3);
  });

  it('counts the rating only once it has settled after 20 rated puzzles', () => {
    const rating = { value: 1150, best: 1150, rated: 19 };
    expect(milestoneValues({ ...emptyProgress(), rating })['puzzle-rating']).toBe(0);
    expect(
      milestoneValues({ ...emptyProgress(), rating: { ...rating, rated: 20 } })['puzzle-rating'],
    ).toBe(1150);
  });

  it('counts finished Learn sections', () => {
    const [first, second] = courseSections;
    const half = lessonsDone(second.id).slice(1);
    const values = milestoneValues({
      ...emptyProgress(),
      courseProgress: { results: [...lessonsDone(first.id), ...half], current: null },
    });
    expect(values['learn-course']).toBe(1);
  });

  it('takes the strongest computer beaten, ignoring losses and draws', () => {
    const gameResults = [game('win', 2), game('loss', 5), game('draw', 4), game('win', 1)];
    expect(milestoneValues({ ...emptyProgress(), gameResults })['computer-wins']).toBe(2);
  });

  it('takes the best timed sprint and ignores runs with no timer', () => {
    const sprintBests = { '1m': 8, '5m': 17, untimed: 40 };
    expect(milestoneValues({ ...emptyProgress(), sprintBests }).sprint).toBe(17);
  });

  it('counts each won position once, and only ones still in the app', () => {
    const [first, second] = wonPositions;
    const positionWins = [
      positionWin('a', first.id),
      positionWin('b', first.id),
      positionWin('c', second.id),
      positionWin('d', 'removed-position'),
    ];
    expect(milestoneValues({ ...emptyProgress(), positionWins })['finish-the-win']).toBe(2);
  });

  it('counts daily challenge days and the best square trainer round', () => {
    const values = milestoneValues({
      ...emptyProgress(),
      routeRuns: [
        { dateKey: '2026-12-01', score: 6, steepTaken: 1, level: 1 },
        { dateKey: '2026-12-02', score: 12, steepTaken: 2, level: 1 },
      ],
      visionScores: { w: [12, 18], b: [21] },
    });
    expect(values['daily-challenge']).toBe(2);
    expect(values['square-trainer']).toBe(21);
  });

  it('takes the most skills mastered at any one level', () => {
    const mastered = (level: 1 | 2, count: number) =>
      Object.fromEntries(
        skills
          .slice(0, count)
          .map((skill) => [skill.id, { cleared: availableRungs(skill.id, level), runs: 3 }]),
      );
    const values = milestoneValues({
      ...emptyProgress(),
      skillProgress: {
        1: mastered(1, 2),
        2: { ...mastered(2, 3), [skills[3].id]: { cleared: [1], runs: 1 } },
      },
    });
    expect(values.skills).toBe(3);
  });
});
