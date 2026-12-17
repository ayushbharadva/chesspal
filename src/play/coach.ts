import {
  canAvoidMateInOne,
  canKeepSafe,
  drawReason,
  matingMoves,
  PIECE_NAMES,
  playMove,
  type Square,
} from '@/chess';
import { bestFreeCapture, NOTABLE_VALUE, valueOf } from '@/play/material';

export type CoachKind = 'allows-mate' | 'free-piece' | 'missed-mate';

export interface CoachWarning {
  kind: CoachKind;
  /** Names this warning, so "Play on" can keep it from repeating. */
  key: string;
  text: string;
  /** The piece in danger, marked on the board; null when there is nothing to mark. */
  square: Square | null;
}

/** The most valuable piece the opponent could take with nothing able to take back, from a knight up. */
function freePiece(fen: string) {
  const capture = bestFreeCapture(fen);
  return capture && valueOf(capture.piece) >= NOTABLE_VALUE ? capture : null;
}

/**
 * A warning about the player's move before the computer replies, or null.
 * Only what the rules prove: a mate in one allowed, a piece left free, a mate in one missed.
 */
export function coachWarning(
  before: string,
  move: string,
  dismissed: ReadonlySet<string> = new Set(),
): CoachWarning | null {
  const played = playMove(before, move);
  if (played.checkmate || drawReason(played.fen)) return null;

  if (matingMoves(played.fen).length > 0 && canAvoidMateInOne(before))
    return {
      kind: 'allows-mate',
      key: 'allows-mate',
      text: 'This lets the computer checkmate you.',
      square: null,
    };

  const free = freePiece(played.fen);
  if (free) {
    const value = valueOf(free.piece);
    const key = `free-piece ${free.piece} ${free.square}`;
    // Taking something worth as much is a trade, not a mistake.
    if (!dismissed.has(key) && valueOf(played.captured) < value && canKeepSafe(before, value, move))
      return {
        kind: 'free-piece',
        key,
        text: `Your ${PIECE_NAMES[free.piece]} on ${free.square} can be taken for free.`,
        square: free.square,
      };
  }

  const mate = matingMoves(before)[0];
  if (mate && !dismissed.has(`missed-mate ${mate}`))
    return {
      kind: 'missed-mate',
      key: `missed-mate ${mate}`,
      text: 'You had a checkmate. Look again.',
      square: null,
    };
  return null;
}
