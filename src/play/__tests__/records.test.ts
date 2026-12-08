import { lineFromSan } from '@/chess';
import {
  isPlayerTurn,
  newGame,
  playComputerMove,
  playPlayerMove,
  resign,
  type PlayGame,
} from '@/play/game';
import {
  addRecord,
  countsAsPractice,
  describeTally,
  KEPT_GAMES,
  PRACTICE_MOVES,
  recordFor,
  tally,
  type GameRecord,
} from '@/play/records';

function play(game: PlayGame, moves: readonly string[]) {
  return moves.reduce(
    (current, move) =>
      isPlayerTurn(current) ? playPlayerMove(current, move) : playComputerMove(current, () => move),
    game,
  );
}
const FOOLS_MATE = lineFromSan(['f3', 'e5', 'g4', 'Qh4#']);
const FINISHED_AT = new Date(2026, 11, 8, 18, 30);

function record(overrides: Partial<GameRecord> = {}): GameRecord {
  return {
    id: 'game-1',
    strength: 3,
    playerColor: 'w',
    outcome: 'win',
    reason: 'checkmate',
    playerMoves: 20,
    undos: 0,
    dateKey: '2026-12-08',
    finishedAt: FINISHED_AT.toISOString(),
    ...overrides,
  };
}

describe('game records', () => {
  it('records a loss, a win and a resignation from the player side', () => {
    const game = play(newGame(2, 'w'), FOOLS_MATE);
    const lost = recordFor(game, FINISHED_AT);
    expect(lost).toEqual({
      id: game.id,
      strength: 2,
      playerColor: 'w',
      outcome: 'loss',
      reason: 'checkmate',
      playerMoves: 2,
      undos: 0,
      dateKey: '2026-12-08',
      finishedAt: FINISHED_AT.toISOString(),
    });
    expect(recordFor(play(newGame(2, 'b'), FOOLS_MATE)).outcome).toBe('win');
    expect(recordFor(resign(newGame(2, 'b'))).reason).toBe('resigned');
  });

  it('records a draw and refuses a game still going', () => {
    const shuffle = ['g1f3', 'g8f6', 'f3g1', 'f6g8'];
    expect(recordFor(play(newGame(1, 'w'), [...shuffle, ...shuffle])).outcome).toBe('draw');
    expect(() => recordFor(newGame(1, 'w'))).toThrow('not over');
  });

  it('adds each game once and keeps the latest games', () => {
    const first = addRecord([], record());
    expect(addRecord(first, record())).toEqual(first);
    const full = Array.from({ length: KEPT_GAMES }, (_, index) => record({ id: `game-${index}` }));
    const added = addRecord(full, record({ id: 'game-new' }));
    expect(added).toHaveLength(KEPT_GAMES);
    expect(added[0].id).toBe('game-1');
    expect(added.at(-1)?.id).toBe('game-new');
  });

  it('counts a game as practice only after enough player moves', () => {
    expect(countsAsPractice(record({ playerMoves: PRACTICE_MOVES - 1 }))).toBe(false);
    expect(countsAsPractice(record({ playerMoves: PRACTICE_MOVES }))).toBe(true);
  });

  it('tallies wins, losses and draws at one strength or all', () => {
    const records = [
      record({ id: 'a' }),
      record({ id: 'b', outcome: 'loss' }),
      record({ id: 'c', outcome: 'draw', strength: 5 }),
    ];
    expect(tally(records)).toEqual({ wins: 1, losses: 1, draws: 1 });
    expect(tally(records, 3)).toEqual({ wins: 1, losses: 1, draws: 0 });
    expect(tally(records, 1)).toEqual({ wins: 0, losses: 0, draws: 0 });
  });

  it('describes a tally in words', () => {
    expect(describeTally({ wins: 3, losses: 1, draws: 0 })).toBe('3 wins · 1 loss · 0 draws');
    expect(describeTally({ wins: 1, losses: 2, draws: 1 })).toBe('1 win · 2 losses · 1 draw');
  });
});
