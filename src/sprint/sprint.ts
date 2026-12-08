import { puzzleById, puzzles as allPuzzles, type Puzzle } from '@/content';
import { checkPuzzleMove } from '@/content/validate';

export const SPRINT_MS = 3 * 60 * 1000;
export const SPRINT_LIVES = 3;
/** The first puzzle's rating; each later puzzle is aimed this many points higher. */
export const FIRST_RATING = 400;
export const RATING_STEP = 35;
/** How far from the target a puzzle may be, before the window widens by the same amount again. */
const RATING_WINDOW = 50;

export type SprintEnd = 'time' | 'mistakes';

/** A run in progress; it lives only on the sprint screen and is never saved. */
export interface SprintRun {
  id: string;
  /** When time runs out, in milliseconds since 1970. */
  deadline: number;
  /** Every puzzle shown so far; the last one is on the board. */
  puzzleIds: readonly string[];
  /** How far into the current puzzle's moves the player is. */
  ply: number;
  solved: number;
  mistakes: number;
  /** The puzzles missed so far, in order, to look over once the run ends. */
  missedIds: readonly string[];
  phase: 'solve' | 'solved' | 'missed' | 'over';
  endReason: SprintEnd | null;
}

export function targetRating(index: number) {
  return FIRST_RATING + RATING_STEP * index;
}

/** A random unused puzzle near the target rating for the `index`th puzzle of a run. */
export function pickPuzzle(
  index: number,
  used: readonly string[],
  random = Math.random,
  puzzles: readonly Puzzle[] = allPuzzles,
) {
  const target = targetRating(index);
  const unused = puzzles.filter((puzzle) => !used.includes(puzzle.id));
  if (!unused.length) throw new Error('No puzzles left');
  for (let window = RATING_WINDOW; ; window += RATING_WINDOW) {
    const near = unused.filter((puzzle) => Math.abs(puzzle.rating - target) <= window);
    if (near.length) return near[Math.floor(random() * near.length)].id;
  }
}

export function startSprint(
  now = Date.now(),
  random = Math.random,
  puzzles: readonly Puzzle[] = allPuzzles,
): SprintRun {
  return {
    id: `sprint-${now}-${Math.random().toString(36).slice(2, 8)}`,
    deadline: now + SPRINT_MS,
    puzzleIds: [pickPuzzle(0, [], random, puzzles)],
    ply: 0,
    solved: 0,
    mistakes: 0,
    missedIds: [],
    phase: 'solve',
    endReason: null,
  };
}

export function currentPuzzle(run: SprintRun) {
  return puzzleById[run.puzzleIds[run.puzzleIds.length - 1]];
}

/** Checks the player's move: a right move goes on, a solved puzzle scores, a wrong one costs a life. */
export function playSprintMove(
  run: SprintRun,
  move: string,
  puzzle = currentPuzzle(run),
): SprintRun {
  if (run.phase !== 'solve') throw new Error('Not waiting for a move');
  const result = checkPuzzleMove(puzzle, run.ply, move);
  if (result.complete) return { ...run, solved: run.solved + 1, phase: 'solved' };
  // The opponent's reply is part of the puzzle, so a right move moves on two plies.
  if (result.correct) return { ...run, ply: run.ply + 2 };
  const mistakes = run.mistakes + 1;
  const missedIds = [...run.missedIds, puzzle.id];
  return mistakes >= SPRINT_LIVES
    ? { ...run, mistakes, missedIds, phase: 'over', endReason: 'mistakes' }
    : { ...run, mistakes, missedIds, phase: 'missed' };
}

/** After the short pause that follows a solved or missed puzzle. */
export function nextPuzzle(
  run: SprintRun,
  random = Math.random,
  puzzles: readonly Puzzle[] = allPuzzles,
): SprintRun {
  if (run.phase !== 'solved' && run.phase !== 'missed')
    throw new Error('The puzzle is not finished');
  const id = pickPuzzle(run.puzzleIds.length, run.puzzleIds, random, puzzles);
  return { ...run, puzzleIds: [...run.puzzleIds, id], ply: 0, phase: 'solve' };
}

export function remainingMs(run: SprintRun, now = Date.now()) {
  return Math.max(0, run.deadline - now);
}

export function timeUp(run: SprintRun): SprintRun {
  return run.phase === 'over' ? run : { ...run, phase: 'over', endReason: 'time' };
}

/** The clock as shown, such as 2:41; a part second counts as a whole one, so 0:00 means time is up. */
export function formatClock(milliseconds: number) {
  const seconds = Math.ceil(milliseconds / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}
