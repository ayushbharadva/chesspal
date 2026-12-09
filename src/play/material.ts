import { freeCaptures, matingMoves, PIECE_VALUES, type PieceType } from '@/chess';

/** Only minor pieces and up are worth pointing out; pawns come and go. */
export const NOTABLE_VALUE = 3;

export function valueOf(piece: PieceType | undefined) {
  return piece ? PIECE_VALUES[piece] : 0;
}

/** The most valuable capture the side to move can make with nothing able to take back. */
export function bestFreeCapture(fen: string) {
  return freeCaptures(fen).reduce<ReturnType<typeof freeCaptures>[number] | null>(
    (best, capture) => (!best || valueOf(capture.piece) > valueOf(best.piece) ? capture : best),
    null,
  );
}

/** Whether taking this capture keeps the gain: no mate in reply and nothing as valuable hangs. */
export function captureHolds(fen: string, value: number) {
  return matingMoves(fen).length === 0 && valueOf(bestFreeCapture(fen)?.piece) < value;
}
