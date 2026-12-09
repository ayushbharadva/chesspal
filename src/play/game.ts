import {
  type ChessColor,
  gameStatus,
  type GameEndReason,
  INITIAL_POSITION,
  readPosition,
} from '@/chess';
import { computerMove, type EngineSettings } from '@/chess/engine';
import { type PuzzleLevel, type WonPosition } from '@/content/types';
import { ENGINE_SETTINGS } from '@/play/strengths';

export type GameEnd = GameEndReason | 'resigned';
export type ColorChoice = ChessColor | 'random';

export interface PlayGame {
  id: string;
  strength: PuzzleLevel;
  playerColor: ChessColor;
  /** The normal start, or a won position to finish. */
  startFen: string;
  /** The won position being finished, or null for an ordinary game. */
  positionId: string | null;
  /** Every move from `startFen` in UCI, kept so repetition can be detected. */
  moves: readonly string[];
  fen: string;
  undos: number;
  /** Moves taken back on the coach's advice; kept apart from undos. */
  takeBacks: number;
  /** Null while the game goes on; only a checkmate or a resignation has a winner. */
  result: { winner: ChessColor | null; reason: GameEnd } | null;
}

export function newGame(
  strength: PuzzleLevel,
  color: ColorChoice,
  random = Math.random,
  now = new Date(),
): PlayGame {
  return {
    id: `game-${now.getTime()}-${Math.random().toString(36).slice(2, 8)}`,
    strength,
    playerColor: color === 'random' ? (random() < 0.5 ? 'w' : 'b') : color,
    startFen: INITIAL_POSITION,
    positionId: null,
    moves: [],
    fen: INITIAL_POSITION,
    undos: 0,
    takeBacks: 0,
    result: null,
  };
}

/** The strongest computer defends; the player is the side to move in the position. */
export const POSITION_STRENGTH: PuzzleLevel = 5;

export function newPositionGame(position: WonPosition, now = new Date()): PlayGame {
  return {
    id: `position-${now.getTime()}-${Math.random().toString(36).slice(2, 8)}`,
    strength: POSITION_STRENGTH,
    playerColor: readPosition(position.fen).turn,
    startFen: position.fen,
    positionId: position.id,
    moves: [],
    fen: position.fen,
    undos: 0,
    takeBacks: 0,
    result: null,
  };
}

export function isPlayerTurn(game: PlayGame) {
  return !game.result && readPosition(game.fen).turn === game.playerColor;
}

/** Moves the player has made, counting from the first. */
export function playerMoveCount(game: Pick<PlayGame, 'moves' | 'playerColor' | 'startFen'>) {
  const half = game.moves.length / 2;
  return readPosition(game.startFen).turn === game.playerColor ? Math.ceil(half) : Math.floor(half);
}

function withMoves(game: PlayGame, moves: readonly string[]): PlayGame {
  const status = gameStatus(moves, game.startFen);
  return {
    ...game,
    moves,
    fen: status.fen,
    result: status.reason ? { winner: status.winner, reason: status.reason } : null,
  };
}

/** Plays the player's move; throws if it is illegal, not their turn, or the game is over. */
export function playPlayerMove(game: PlayGame, move: string) {
  if (!isPlayerTurn(game)) throw new Error("Not the player's turn");
  return withMoves(game, [...game.moves, move]);
}

export function playComputerMove(
  game: PlayGame,
  choose: (fen: string, settings: EngineSettings) => string = computerMove,
) {
  if (game.result || isPlayerTurn(game)) throw new Error("Not the computer's turn");
  return withMoves(game, [...game.moves, choose(game.fen, ENGINE_SETTINGS[game.strength])]);
}

/** Undo works on the player's turn once they have moved, and not after the game ends. */
export function canUndo(game: PlayGame) {
  return isPlayerTurn(game) && playerMoveCount(game) > 0;
}

/** Takes back the computer's reply and the player's move before it, so it is the player's turn again. */
export function undo(game: PlayGame) {
  if (!canUndo(game)) throw new Error('Nothing to undo');
  return { ...withMoves(game, game.moves.slice(0, -2)), undos: game.undos + 1 };
}

/** The player's last move can be taken back before the computer replies, while the game goes on. */
export function canTakeBack(game: PlayGame) {
  return !game.result && !isPlayerTurn(game) && playerMoveCount(game) > 0;
}

/** Takes back only the player's last move, so they can choose another. */
export function takeBack(game: PlayGame) {
  if (!canTakeBack(game)) throw new Error('Nothing to take back');
  return { ...withMoves(game, game.moves.slice(0, -1)), takeBacks: game.takeBacks + 1 };
}

export function resign(game: PlayGame): PlayGame {
  if (game.result) throw new Error('The game is already over');
  return {
    ...game,
    result: { winner: game.playerColor === 'w' ? 'b' : 'w', reason: 'resigned' },
  };
}
