import { INITIAL_POSITION, lineFromSan } from '@/chess';
import { wonPositionById } from '@/content/won-positions';
import {
  canTakeBack,
  canUndo,
  isPlayerTurn,
  newGame,
  newPositionGame,
  playComputerMove,
  POSITION_STRENGTH,
  playerMoveCount,
  playPlayerMove,
  resign,
  takeBack,
  undo,
  type PlayGame,
} from '@/play/game';

/** Replays a line, the player and a scripted computer taking turns. */
function play(game: PlayGame, moves: readonly string[]) {
  return moves.reduce(
    (current, move) =>
      isPlayerTurn(current) ? playPlayerMove(current, move) : playComputerMove(current, () => move),
    game,
  );
}

describe('a game against the computer', () => {
  it('starts with the chosen or a random colour', () => {
    const game = newGame(3, 'w', Math.random, new Date(1000));
    expect(game).toEqual({
      id: expect.stringMatching(/^game-1000-\w+$/),
      strength: 3,
      playerColor: 'w',
      startFen: INITIAL_POSITION,
      positionId: null,
      moves: [],
      fen: INITIAL_POSITION,
      undos: 0,
      takeBacks: 0,
      result: null,
    });
    expect(newGame(3, 'random', () => 0.2).playerColor).toBe('w');
    expect(newGame(3, 'random', () => 0.7).playerColor).toBe('b');
    expect(newGame(3, 'w').id).not.toBe(newGame(3, 'w').id);
  });

  it('lets white move first and black wait for the computer', () => {
    expect(isPlayerTurn(newGame(1, 'w'))).toBe(true);
    const asBlack = newGame(1, 'b');
    expect(isPlayerTurn(asBlack)).toBe(false);
    expect(() => playPlayerMove(asBlack, 'e7e5')).toThrow("Not the player's turn");
    expect(isPlayerTurn(playComputerMove(asBlack, () => 'e2e4'))).toBe(true);
  });

  it('rejects illegal moves and moves out of turn', () => {
    const game = newGame(1, 'w');
    expect(() => playPlayerMove(game, 'e2e5')).toThrow();
    expect(() => playComputerMove(game, () => 'e7e5')).toThrow("Not the computer's turn");
    const moved = playPlayerMove(game, 'e2e4');
    expect(() => playPlayerMove(moved, 'd2d4')).toThrow("Not the player's turn");
    expect(() => playComputerMove(moved, () => 'e7e4')).toThrow();
  });

  it('asks the engine for a legal reply at the game strength', () => {
    const choose = jest.fn(() => 'e7e5');
    const game = playComputerMove(playPlayerMove(newGame(4, 'w'), 'e2e4'), choose);
    expect(choose).toHaveBeenCalledWith(expect.stringContaining(' b '), {
      level: 3,
      randomness: 50,
    });
    expect(game.moves).toEqual(['e2e4', 'e7e5']);
    expect(playComputerMove(playPlayerMove(newGame(1, 'w'), 'e2e4')).moves).toHaveLength(2);
  });

  it('ends with a winner on checkmate', () => {
    const lost = play(newGame(2, 'w'), lineFromSan(['f3', 'e5', 'g4', 'Qh4#']));
    expect(lost.result).toEqual({ winner: 'b', reason: 'checkmate' });
    expect(isPlayerTurn(lost)).toBe(false);
    expect(() => playPlayerMove(lost, 'a2a3')).toThrow();
    const won = play(newGame(2, 'b'), lineFromSan(['f3', 'e5', 'g4', 'Qh4#']));
    expect(won.result).toEqual({ winner: 'b', reason: 'checkmate' });
  });

  it('ends without a winner on repetition', () => {
    const shuffle = ['g1f3', 'g8f6', 'f3g1', 'f6g8'];
    const game = play(newGame(2, 'w'), [...shuffle, ...shuffle]);
    expect(game.result).toEqual({ winner: null, reason: 'repetition' });
  });

  it('undoes the computer reply and the player move together', () => {
    const asWhite = newGame(3, 'w');
    expect(canUndo(asWhite)).toBe(false);
    const afterReply = play(asWhite, ['e2e4', 'e7e5']);
    expect(canUndo(afterReply)).toBe(true);
    expect(canUndo(playPlayerMove(afterReply, 'g1f3'))).toBe(false);
    const undone = undo(afterReply);
    expect(undone).toMatchObject({ moves: [], fen: INITIAL_POSITION, undos: 1 });

    const asBlack = play(newGame(3, 'b'), ['e2e4']);
    expect(canUndo(asBlack)).toBe(false);
    expect(() => undo(asBlack)).toThrow('Nothing to undo');
    expect(undo(play(asBlack, ['e7e5', 'g1f3'])).moves).toEqual(['e2e4']);
  });

  it("takes back only the player's move, before the computer replies", () => {
    const asWhite = newGame(3, 'w');
    expect(canTakeBack(asWhite)).toBe(false);
    const moved = playPlayerMove(asWhite, 'e2e4');
    expect(canTakeBack(moved)).toBe(true);
    expect(takeBack(moved)).toMatchObject({
      moves: [],
      fen: INITIAL_POSITION,
      undos: 0,
      takeBacks: 1,
    });
    expect(canTakeBack(play(moved, ['e7e5']))).toBe(false);
    // As Black, the computer's opening move is never taken back.
    const asBlack = play(newGame(3, 'b'), ['e2e4']);
    expect(canTakeBack(asBlack)).toBe(false);
    expect(() => takeBack(asBlack)).toThrow('Nothing to take back');
    expect(takeBack(play(asBlack, ['e7e5'])).moves).toEqual(['e2e4']);
    const lost = play(newGame(2, 'w'), lineFromSan(['f3', 'e5', 'g4', 'Qh4#']));
    expect(canTakeBack(lost)).toBe(false);
  });

  it('allows no undo once the game is over', () => {
    const lost = play(newGame(2, 'w'), lineFromSan(['f3', 'e5', 'g4', 'Qh4#']));
    expect(canUndo(lost)).toBe(false);
    expect(canUndo(resign(play(newGame(2, 'w'), ['e2e4', 'e7e5'])))).toBe(false);
  });

  it('counts only the player moves', () => {
    const line = ['e2e4', 'e7e5', 'g1f3'];
    expect(playerMoveCount(play(newGame(1, 'w'), line))).toBe(2);
    expect(playerMoveCount(play(newGame(1, 'b'), line))).toBe(1);
  });

  it('starts a won position against the strongest computer, as the side to move', () => {
    const blackQueen = wonPositionById['black-queen-against-pawns'];
    const game = newPositionGame(blackQueen, new Date(1000));
    expect(game).toMatchObject({
      id: expect.stringMatching(/^position-1000-\w+$/),
      strength: POSITION_STRENGTH,
      playerColor: 'b',
      startFen: blackQueen.fen,
      positionId: blackQueen.id,
      fen: blackQueen.fen,
    });
    expect(isPlayerTurn(game)).toBe(true);
    const moved = play(game, ['d8d1', 'g1g2']);
    expect(playerMoveCount(moved)).toBe(1);
    expect(isPlayerTurn(moved)).toBe(true);
    expect(undo(moved).fen).toBe(blackQueen.fen);
  });

  it('resigns as a loss for the player', () => {
    expect(resign(newGame(5, 'w')).result).toEqual({ winner: 'b', reason: 'resigned' });
    expect(resign(newGame(5, 'b')).result).toEqual({ winner: 'w', reason: 'resigned' });
    expect(() => resign(resign(newGame(5, 'w')))).toThrow('already over');
  });
});
