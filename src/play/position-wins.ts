import { type PlayGame } from '@/play/game';
import { dateKey } from '@/utils/date-key';

/** A won position finished with checkmate; a try that fell short is not saved. */
export interface PositionWin {
  id: string;
  positionId: string;
  dateKey: string;
  finishedAt: string;
}

/** Only the most recent wins are kept. */
export const KEPT_POSITION_WINS = 200;

/** The win to save for this game, or null when it was not a won position finished with checkmate. */
export function positionWinFor(game: PlayGame, now = new Date()): PositionWin | null {
  if (!game.positionId || game.result?.reason !== 'checkmate') return null;
  if (game.result.winner !== game.playerColor) return null;
  return {
    id: game.id,
    positionId: game.positionId,
    dateKey: dateKey(now),
    finishedAt: now.toISOString(),
  };
}

export function addPositionWin(wins: readonly PositionWin[], win: PositionWin) {
  if (wins.some((item) => item.id === win.id)) return [...wins];
  return [...wins, win].slice(-KEPT_POSITION_WINS);
}

export function wonPositionIds(wins: readonly PositionWin[]) {
  return new Set(wins.map((win) => win.positionId));
}
