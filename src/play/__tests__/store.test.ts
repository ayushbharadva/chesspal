import { practiceDates } from '@/progress/activity';
import { useProgressStore } from '@/progress/store';
import { emptyProgress } from '@/progress/types';
import { isPlayerTurn, newGame, playComputerMove, playPlayerMove, resign } from '@/play/game';
import { PRACTICE_MOVES, type GameRecord } from '@/play/records';
import { decodeProgress, validProgress } from '@/storage/schema';
import { dateKey } from '@/utils/date-key';

const state = useProgressStore.getState;
/** Both sides push their pawns one square on each file, then two more. */
const PAWN_PUSHES = [...'abcdefgh', 'a', 'b'].flatMap((file, index) =>
  index < 8 ? [`${file}2${file}3`, `${file}7${file}6`] : [`${file}3${file}4`, `${file}6${file}5`],
);

function longGame() {
  const game = PAWN_PUSHES.reduce(
    (current, move) =>
      isPlayerTurn(current) ? playPlayerMove(current, move) : playComputerMove(current, () => move),
    newGame(3, 'w'),
  );
  return resign(game);
}

beforeEach(() => useProgressStore.setState({ ...emptyProgress(), hydrated: true }));

it('saves a finished game once and ignores a game still going', () => {
  const going = newGame(2, 'b');
  state().recordGame(going);
  expect(state().gameResults).toEqual([]);
  const finished = resign(going);
  state().recordGame(finished);
  state().recordGame(finished);
  expect(state().gameResults).toEqual([
    expect.objectContaining({ id: finished.id, strength: 2, outcome: 'loss', reason: 'resigned' }),
  ]);
});

it('counts a game as a practice day only after enough moves', () => {
  state().recordGame(resign(newGame(1, 'w')));
  expect(practiceDates({ gameResults: state().gameResults })).toEqual([]);
  const game = longGame();
  expect(game.moves).toHaveLength(PRACTICE_MOVES * 2);
  expect(game.result).toEqual({ winner: 'b', reason: 'resigned' });
  state().recordGame(game);
  expect(practiceDates({ gameResults: state().gameResults })).toEqual([dateKey()]);
});

it('loads saves from before games with no results and rejects malformed ones', () => {
  const { gameResults: _games, ...older } = emptyProgress();
  expect(decodeProgress(JSON.stringify({ state: older, version: 1 })).state.gameResults).toEqual(
    [],
  );
  state().recordGame(resign(newGame(4, 'w')));
  const saved = state().gameResults[0];
  const withGames = { ...emptyProgress(), gameResults: [saved] };
  expect(
    decodeProgress(JSON.stringify({ state: withGames, version: 1 })).state.gameResults,
  ).toEqual([saved]);
  const broken: Partial<Record<keyof GameRecord, unknown>>[] = [
    { strength: 6 },
    { playerColor: 'white' },
    { outcome: 'won' },
    { reason: 'timeout' },
    { playerMoves: -1 },
    { dateKey: '2026-13-01' },
    { finishedAt: 'yesterday' },
  ];
  for (const change of broken)
    expect(validProgress({ ...emptyProgress(), gameResults: [{ ...saved, ...change }] })).toBe(
      false,
    );
});
