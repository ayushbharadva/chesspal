import { type ChessColor } from '@/chess';
import { type PuzzleLevel } from '@/content/types';
import { type GameEnd, playerMoveCount, type PlayGame } from '@/play/game';
import { dateKey } from '@/utils/date-key';

export type GameOutcome = 'win' | 'loss' | 'draw';

/** A finished game as saved on the phone; the moves themselves are not kept. */
export interface GameRecord {
  id: string;
  strength: PuzzleLevel;
  playerColor: ChessColor;
  outcome: GameOutcome;
  reason: GameEnd;
  playerMoves: number;
  undos: number;
  dateKey: string;
  finishedAt: string;
}

/** Only the most recent games are kept. */
export const KEPT_GAMES = 500;
/** A game counts toward the practice streak once the player has made this many moves. */
export const PRACTICE_MOVES = 10;

export function recordFor(game: PlayGame, now = new Date()): GameRecord {
  if (!game.result) throw new Error('The game is not over');
  const { winner, reason } = game.result;
  return {
    id: game.id,
    strength: game.strength,
    playerColor: game.playerColor,
    outcome: winner === null ? 'draw' : winner === game.playerColor ? 'win' : 'loss',
    reason,
    playerMoves: playerMoveCount(game),
    undos: game.undos,
    dateKey: dateKey(now),
    finishedAt: now.toISOString(),
  };
}

/** Adds a game once, however often it is recorded, keeping the latest games. */
export function addRecord(records: readonly GameRecord[], record: GameRecord) {
  if (records.some((item) => item.id === record.id)) return [...records];
  return [...records, record].slice(-KEPT_GAMES);
}

export function countsAsPractice(record: GameRecord) {
  return record.playerMoves >= PRACTICE_MOVES;
}

/** Wins, losses and draws, at one strength or at all of them. */
export function tally(records: readonly GameRecord[], strength?: PuzzleLevel) {
  const counted = records.filter(
    (record) => strength === undefined || record.strength === strength,
  );
  return {
    wins: counted.filter((record) => record.outcome === 'win').length,
    losses: counted.filter((record) => record.outcome === 'loss').length,
    draws: counted.filter((record) => record.outcome === 'draw').length,
  };
}

/** "3 wins · 1 loss · 0 draws" */
export function describeTally({ wins, losses, draws }: ReturnType<typeof tally>) {
  const count = (number: number, one: string, many: string) =>
    `${number} ${number === 1 ? one : many}`;
  return [
    count(wins, 'win', 'wins'),
    count(losses, 'loss', 'losses'),
    count(draws, 'draw', 'draws'),
  ].join(' · ');
}
