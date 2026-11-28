import { type Attempt } from '@/progress/types';
import {
  applyRating,
  isFirstTry,
  levelForRating,
  ratingChange,
  startingRating,
} from '@/workout/rating';

it('starts each level in the middle of its band', () => {
  expect(startingRating(1)).toEqual({ value: 550, best: 550, rated: 0 });
  expect(startingRating(3).value).toBe(1150);
  expect(startingRating(5).value).toBe(1750);
  for (const level of [1, 2, 3, 4, 5] as const)
    expect(levelForRating(startingRating(level).value)).toBe(level);
});

it('maps ratings to the same bands the content pipeline uses', () => {
  expect(levelForRating(100)).toBe(1);
  expect(levelForRating(699)).toBe(1);
  expect(levelForRating(700)).toBe(2);
  expect(levelForRating(999)).toBe(2);
  expect(levelForRating(1000)).toBe(3);
  expect(levelForRating(1300)).toBe(4);
  expect(levelForRating(1600)).toBe(5);
  expect(levelForRating(2400)).toBe(5);
});

it('gains more for harder puzzles and loses more on easier ones', () => {
  const rating = startingRating(2);
  expect(ratingChange(rating, 850, true)).toBe(20);
  expect(ratingChange(rating, 850, false)).toBe(-20);
  expect(ratingChange(rating, 1100, true)).toBeGreaterThan(20);
  expect(ratingChange(rating, 600, false)).toBeLessThan(-20);
});

it('moves faster while provisional, then settles', () => {
  let rating = startingRating(2);
  for (let index = 0; index < 20; index += 1) rating = applyRating(rating, 850, true);
  expect(rating.rated).toBe(20);
  expect(rating.value).toBeGreaterThan(1000);
  const settled = { ...rating, value: 850 };
  expect(ratingChange(settled, 850, true)).toBe(10);
});

it('keeps the best rating and never drops below the floor', () => {
  const up = applyRating(startingRating(1), 550, true);
  const down = applyRating(up, 550, false);
  expect(down.best).toBe(up.value);
  expect(down.value).toBeLessThan(up.value);
  let low = { value: 101, best: 550, rated: 30 };
  low = applyRating(low, 400, false);
  expect(low.value).toBe(100);
});

it('rates only the first try at a puzzle', () => {
  const attempt: Attempt = {
    id: 'a',
    puzzleId: 'p1',
    independent: true,
    dateKey: '2026-11-18',
    completedAt: '2026-11-18T10:00:00.000Z',
  };
  expect(isFirstTry([], 'p1')).toBe(true);
  expect(isFirstTry([attempt], 'p1')).toBe(false);
  expect(isFirstTry([attempt], 'p2')).toBe(true);
});
