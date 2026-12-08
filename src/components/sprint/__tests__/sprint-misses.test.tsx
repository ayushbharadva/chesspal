import { fireEvent, render, screen } from '@testing-library/react-native';

import { describeMove, positionAfter } from '@/chess';
import { puzzles } from '@/content';
import { SprintMisses } from '@/components/sprint/sprint-misses';

jest.mock('@/sounds/play-sound', () => ({ playSound: jest.fn() }));

const short = puzzles.find((puzzle) => puzzle.moves.length === 1)!;
const long = puzzles.find((puzzle) => puzzle.moves.length === 3)!;

it('shows a one-move miss with its answer and explanation, and goes back', async () => {
  const onBack = jest.fn();
  await render(<SprintMisses puzzleIds={[short.id]} onBack={onBack} />);
  expect(screen.getByText('Miss 1 of 1')).toBeOnTheScreen();
  expect(screen.getByText(short.goal)).toBeOnTheScreen();
  expect(
    screen.getByText(`Your move: ${describeMove(short.fen, short.moves[0])}`),
  ).toBeOnTheScreen();
  expect(screen.getByText(short.explanation)).toBeOnTheScreen();
  expect(screen.queryByText(/^Answer · step/)).toBeNull();
  expect(screen.queryByRole('button', { name: 'Next move' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Next' })).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Back to result' }));
  expect(onBack).toHaveBeenCalledTimes(1);
});

it('steps through a longer answer, and between misses from the start', async () => {
  await render(<SprintMisses puzzleIds={[long.id, short.id]} onBack={jest.fn()} />);
  expect(screen.getByText('Miss 1 of 2')).toBeOnTheScreen();
  expect(screen.getByText('Answer · step 1 of 3')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Previous move' })).toBeDisabled();
  expect(screen.getByRole('button', { name: 'Previous' })).toBeDisabled();

  await fireEvent.press(screen.getByRole('button', { name: 'Next move' }));
  const afterFirst = positionAfter(long.fen, long.moves, 1);
  expect(screen.getByText('Answer · step 2 of 3')).toBeOnTheScreen();
  expect(
    screen.getByText(`Their reply: ${describeMove(afterFirst, long.moves[1])}`),
  ).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Next move' }));
  expect(screen.getByText('Answer · step 3 of 3')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Next move' })).toBeDisabled();
  await fireEvent.press(screen.getByRole('button', { name: 'Previous move' }));
  expect(screen.getByText('Answer · step 2 of 3')).toBeOnTheScreen();

  await fireEvent.press(screen.getByRole('button', { name: 'Next' }));
  expect(screen.getByText('Miss 2 of 2')).toBeOnTheScreen();
  expect(
    screen.getByText(`Your move: ${describeMove(short.fen, short.moves[0])}`),
  ).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled();

  await fireEvent.press(screen.getByRole('button', { name: 'Previous' }));
  // Going back to a miss starts its answer again.
  expect(screen.getByText('Answer · step 1 of 3')).toBeOnTheScreen();
});
