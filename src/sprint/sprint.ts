import { puzzleById, puzzles as allPuzzles, type Puzzle } from '@/content';
import { checkPuzzleMove } from '@/content/validate';

export type SprintMode = '1m' | '2m' | '3m' | '5m' | 'untimed';

/** Each run length the player can pick; null means no timer. */
export const SPRINT_MODES: readonly { mode: SprintMode; label: string; ms: number | null }[] = [
  { mode: '1m', label: '1 min', ms: 60_000 },
  { mode: '2m', label: '2 min', ms: 120_000 },
  { mode: '3m', label: '3 min', ms: 180_000 },
  { mode: '5m', label: '5 min', ms: 300_000 },
  { mode: 'untimed', label: 'No timer', ms: null },
];
/** The mode before a player picks one, and the mode of runs saved before there were modes. */
export const DEFAULT_SPRINT_MODE: SprintMode = '3m';
export const SPRINT_LIVES = 3;
/** The first puzzle's rating; each later puzzle is aimed this many points higher. */
export const FIRST_RATING = 400;
export const RATING_STEP = 35;
/** How far from the target a puzzle may be, before the window widens by the same amount again. */
const RATING_WINDOW = 50;

export type SprintEnd = 'time' | 'mistakes' | 'all-solved';

export function sprintModeLabel(mode: SprintMode) {
  return SPRINT_MODES.find((option) => option.mode === mode)!.label;
}

/** A run in progress; it lives only on the sprint screen and is never saved. */
export interface SprintRun {
  id: string;
  mode: SprintMode;
  /** When time runs out, in milliseconds since 1970; null with no timer. */
  deadline: number | null;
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

function msFor(mode: SprintMode) {
  return SPRINT_MODES.find((option) => option.mode === mode)!.ms;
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
  mode: SprintMode,
  now = Date.now(),
  random = Math.random,
  puzzles: readonly Puzzle[] = allPuzzles,
): SprintRun {
  const ms = msFor(mode);
  return {
    id: `sprint-${now}-${Math.random().toString(36).slice(2, 8)}`,
    mode,
    deadline: ms === null ? null : now + ms,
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
  // Only a long run with no timer could ever get here.
  if (run.puzzleIds.length >= puzzles.length)
    return { ...run, phase: 'over', endReason: 'all-solved' };
  const id = pickPuzzle(run.puzzleIds.length, run.puzzleIds, random, puzzles);
  return { ...run, puzzleIds: [...run.puzzleIds, id], ply: 0, phase: 'solve' };
}

/** Time left, or null for a run with no timer. */
export function remainingMs(run: SprintRun, now = Date.now()) {
  return run.deadline === null ? null : Math.max(0, run.deadline - now);
}

export function timeUp(run: SprintRun): SprintRun {
  return run.phase === 'over' ? run : { ...run, phase: 'over', endReason: 'time' };
}

/** The clock as shown, such as 2:41; a part second counts as a whole one, so 0:00 means time is up. */
export function formatClock(milliseconds: number) {
  const seconds = Math.ceil(milliseconds / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}
