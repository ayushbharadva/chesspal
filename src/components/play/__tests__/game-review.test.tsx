import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { INITIAL_POSITION, lineFromSan } from '@/chess';
import { GameReview } from '@/components/play/game-review';

jest.mock('@/sounds/play-sound', () => ({ playSound: jest.fn() }));

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

async function showReview(san: string[], playerColor: 'w' | 'b' = 'w') {
  const onBack = jest.fn();
  await render(
    <GameReview
      game={{ moves: lineFromSan(san), playerColor, startFen: INITIAL_POSITION }}
      onBack={onBack}
    />,
  );
  expect(screen.getByText('Looking over your game…')).toBeOnTheScreen();
  await act(() => jest.advanceTimersByTime(1));
  return onBack;
}

it('steps through the mistakes, then the good moment', async () => {
  const onBack = await showReview(['e4', 'Nc6', 'Nf3', 'Nd4', 'Bc4', 'e6', 'Nxd4']);
  expect(screen.queryByText('No big mistakes found. Nice game.')).toBeNull();
  expect(screen.getByText('Mistake 1 of 1')).toBeOnTheScreen();
  expect(screen.getByText('Move 3')).toBeOnTheScreen();
  expect(screen.getByText('The knight on d4 was free to take.')).toBeOnTheScreen();
  // The board shows the position before the mistake.
  expect(screen.getByTestId('square-c4')).toHaveProp('accessibilityLabel', 'c4, empty');
  expect(screen.getByRole('button', { name: 'Previous' })).toBeDisabled();

  await fireEvent.press(screen.getByRole('button', { name: 'Next' }));
  expect(screen.getByText('Good move')).toBeOnTheScreen();
  expect(screen.getByText('Move 4')).toBeOnTheScreen();
  expect(screen.getByText('You won a knight for free.')).toBeOnTheScreen();
  expect(screen.getByTestId('square-d4')).toHaveProp('accessibilityLabel', 'd4, white knight');
  expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled();

  await fireEvent.press(screen.getByRole('button', { name: 'Previous' }));
  expect(screen.getByText('Mistake 1 of 1')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Back to result' }));
  expect(onBack).toHaveBeenCalledTimes(1);
});

it('says so when there were no big mistakes, and still shows the good moment', async () => {
  await showReview(['e4', 'e5', 'Qh5', 'Nc6', 'Bc4', 'Nf6', 'Qxf7#']);
  expect(screen.getByText('No big mistakes found. Nice game.')).toBeOnTheScreen();
  expect(screen.getByText('Checkmate! Well played.')).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'Next' })).toBeNull();
});

it('shows only the message and the way back after a quiet game', async () => {
  await showReview(['e4', 'e5'], 'b');
  expect(screen.getByText('No big mistakes found. Nice game.')).toBeOnTheScreen();
  expect(screen.queryByTestId('square-e4')).toBeNull();
  expect(screen.getByRole('button', { name: 'Back to result' })).toBeOnTheScreen();
});
