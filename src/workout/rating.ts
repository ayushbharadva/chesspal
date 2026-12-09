import { type PuzzleLevel } from '@/content/types';
import { type Attempt } from '@/progress/types';

/** The player's puzzle rating, on the same scale as the Lichess ratings of the bundled puzzles. */
export interface PuzzleRating {
  value: number;
  best: number;
  /** Puzzles rated so far; the first few move the rating faster while it finds its place. */
  rated: number;
}

/** Each level's rating band starts here, matching how the content pipeline sorts puzzles. */
const LEVEL_FLOORS: readonly [PuzzleLevel, number][] = [
  [5, 1600],
  [4, 1300],
  [3, 1000],
  [2, 700],
];
/** A new rating sits in the middle of its level's band. */
const LEVEL_STARTS: Record<PuzzleLevel, number> = { 1: 550, 2: 850, 3: 1150, 4: 1450, 5: 1750 };
/** Rated puzzles before the rating settles: it moves faster until then. */
export const PROVISIONAL_PUZZLES = 20;
const PROVISIONAL_K = 40;
const SETTLED_K = 20;
const MIN_RATING = 100;

export function startingRating(level: PuzzleLevel): PuzzleRating {
  return { value: LEVEL_STARTS[level], best: LEVEL_STARTS[level], rated: 0 };
}

export function levelForRating(value: number): PuzzleLevel {
  return LEVEL_FLOORS.find(([, floor]) => value >= floor)?.[0] ?? 1;
}

/** Elo: a solve against a harder puzzle gains more, a miss against an easier one loses more. */
export function ratingChange(rating: PuzzleRating, puzzleRating: number, solved: boolean) {
  const expected = 1 / (1 + 10 ** ((puzzleRating - rating.value) / 400));
  const k = rating.rated < PROVISIONAL_PUZZLES ? PROVISIONAL_K : SETTLED_K;
  const change = Math.round(k * (Number(solved) - expected));
  return Math.max(MIN_RATING, rating.value + change) - rating.value;
}

export function applyRating(
  rating: PuzzleRating,
  puzzleRating: number,
  solved: boolean,
): PuzzleRating {
  const value = rating.value + ratingChange(rating, puzzleRating, solved);
  return { value, best: Math.max(rating.best, value), rated: rating.rated + 1 };
}

/** A rating change with its sign, such as +12 or −8. */
export function formatRatingChange(change: number) {
  return change < 0 ? `−${-change}` : `+${change}`;
}

/** Only the first try at a puzzle is rated; reviews and replays leave the rating alone. */
export function isFirstTry(attempts: Attempt[], puzzleId: string) {
  return !attempts.some((attempt) => attempt.puzzleId === puzzleId);
}
