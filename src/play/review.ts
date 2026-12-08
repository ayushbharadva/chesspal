import {
  canAvoidMateInOne,
  type ChessColor,
  describeMove,
  freeCaptures,
  isSquareAttacked,
  matingMoves,
  PIECE_NAMES,
  PIECE_VALUES,
  type PieceType,
  playMove,
  readPosition,
  type Square,
} from '@/chess';
import { type PlayGame } from '@/play/game';

export type ReviewKind =
  'allowed-mate' | 'missed-mate' | 'lost-piece' | 'missed-piece' | 'checkmate' | 'won-piece';

export interface ReviewMoment {
  kind: ReviewKind;
  tone: 'mistake' | 'good';
  /** The move number as written in chess notation, counting from 1. */
  moveNumber: number;
  /** The position to show on the board. */
  fen: string;
  arrow: [Square, Square] | null;
  /** A square to mark: red for a mistake, such as the piece that was lost; green for a good moment. */
  square: Square | null;
  text: string;
}

export interface GameReview {
  /** At most three, in game order. */
  mistakes: ReviewMoment[];
  goodMoment: ReviewMoment | null;
}

/** Only minor pieces and up are worth pointing out; pawns come and go. */
const NOTABLE_VALUE = 3;
const MAXIMUM_MISTAKES = 3;
const SEVERITY = { allowedMate: 200, missedMate: 100, checkmate: 100 };

interface Candidate extends ReviewMoment {
  ply: number;
  severity: number;
}

type Ply = ReturnType<typeof playMove> & { before: string; uci: string };

function arrowOf(uci: string): [Square, Square] {
  return [uci.slice(0, 2) as Square, uci.slice(2, 4) as Square];
}

function valueOf(piece: PieceType | undefined) {
  return piece ? PIECE_VALUES[piece] : 0;
}

function bestFreeCapture(fen: string) {
  return freeCaptures(fen).reduce<ReturnType<typeof freeCaptures>[number] | null>(
    (best, capture) => (!best || valueOf(capture.piece) > valueOf(best.piece) ? capture : best),
    null,
  );
}

/** Whether taking this capture keeps the gain: no mate in reply and nothing as valuable hangs. */
function captureHolds(fen: string, value: number) {
  return matingMoves(fen).length === 0 && valueOf(bestFreeCapture(fen)?.piece) < value;
}

/**
 * Every problem and highlight of one player move, before choosing the single one shown,
 * and what the player missed, so the next move does not point out the same thing again.
 */
function candidatesFor(
  plies: readonly Ply[],
  index: number,
  previouslyMissed: ReadonlySet<string>,
) {
  const { before, fen: after, uci, captured, checkmate } = plies[index];
  // The position's own move number, so a game from a won position counts on from it.
  const moveNumber = Number(before.split(' ')[5]);
  const reply = plies[index + 1];
  const gained = valueOf(captured);
  const candidates: Candidate[] = [];
  const add = (candidate: Omit<Candidate, 'ply' | 'moveNumber'>) =>
    candidates.push({ ...candidate, ply: index, moveNumber });

  if (checkmate) {
    add({
      kind: 'checkmate',
      tone: 'good',
      severity: SEVERITY.checkmate,
      fen: after,
      arrow: arrowOf(uci),
      square:
        readPosition(after).pieces.find(
          (piece) => piece.type === 'k' && piece.color === turnOf(after),
        )?.square ?? null,
      text: 'Checkmate! Well played.',
    });
    return { candidates, missed: new Set<string>() };
  }

  const mateAgainst = matingMoves(after);
  if (mateAgainst.length > 0 && canAvoidMateInOne(before)) {
    add({
      kind: 'allowed-mate',
      tone: 'mistake',
      severity: SEVERITY.allowedMate,
      fen: after,
      arrow: arrowOf(mateAgainst[0]),
      square: null,
      text: 'This let the computer checkmate you.',
    });
  }

  const missed = new Set<string>();
  const mate = matingMoves(before)[0];
  if (mate) {
    missed.add(`mate ${mate}`);
    if (!previouslyMissed.has(`mate ${mate}`))
      add({
        kind: 'missed-mate',
        tone: 'mistake',
        severity: SEVERITY.missedMate,
        fen: before,
        arrow: arrowOf(mate),
        square: null,
        text: `You had checkmate: ${describeMove(before, mate)}.`,
      });
  }

  const lost = valueOf(reply?.captured);
  if (
    reply?.captured &&
    lost >= NOTABLE_VALUE &&
    gained < lost &&
    !isSquareAttacked(reply.fen, reply.to, turnOf(before))
  ) {
    add({
      kind: 'lost-piece',
      tone: 'mistake',
      severity: lost,
      fen: after,
      arrow: [reply.from, reply.to],
      square: reply.to,
      text: `Your ${PIECE_NAMES[reply.captured]} on ${reply.to} was taken, and nothing could take back.`,
    });
  }

  const free = bestFreeCapture(before);
  const freeValue = valueOf(free?.piece);
  if (
    free &&
    freeValue >= NOTABLE_VALUE &&
    gained < freeValue &&
    captureHolds(playMove(before, free.move).fen, freeValue)
  ) {
    missed.add(`piece ${free.square}`);
    if (!previouslyMissed.has(`piece ${free.square}`))
      add({
        kind: 'missed-piece',
        tone: 'mistake',
        severity: freeValue,
        fen: before,
        arrow: arrowOf(free.move),
        square: free.square,
        text: `The ${PIECE_NAMES[free.piece]} on ${free.square} was free to take.`,
      });
  }

  // Taking back after the computer took a piece is a trade, not a free piece.
  const traded = valueOf(plies[index - 1]?.captured) >= NOTABLE_VALUE;
  if (
    captured &&
    gained >= NOTABLE_VALUE &&
    !traded &&
    !isSquareAttacked(after, plies[index].to, turnOf(after)) &&
    captureHolds(after, gained)
  ) {
    add({
      kind: 'won-piece',
      tone: 'good',
      severity: gained,
      fen: after,
      arrow: arrowOf(uci),
      square: plies[index].to,
      text: `You won a ${PIECE_NAMES[captured]} for free.`,
    });
  }
  return { candidates, missed };
}

function turnOf(fen: string): ChessColor {
  return fen.split(' ')[1] as ChessColor;
}

function byMostSevere(first: Candidate, second: Candidate) {
  return second.severity - first.severity || first.ply - second.ply;
}

function withoutRanking({ ply: _ply, severity: _severity, ...moment }: Candidate): ReviewMoment {
  return moment;
}

/** Up to three of the player's biggest mistakes and their best moment, found with plain chess rules. */
export function reviewGame(game: Pick<PlayGame, 'moves' | 'playerColor' | 'startFen'>): GameReview {
  const plies: Ply[] = [];
  let fen = game.startFen;
  for (const uci of game.moves) {
    const result = playMove(fen, uci);
    plies.push({ ...result, before: fen, uci });
    fen = result.fen;
  }

  const mistakes: Candidate[] = [];
  const goodMoments: Candidate[] = [];
  let previouslyMissed: ReadonlySet<string> = new Set();
  plies.forEach((ply, index) => {
    if (turnOf(ply.before) !== game.playerColor) return;
    const { candidates, missed } = candidatesFor(plies, index, previouslyMissed);
    previouslyMissed = missed;
    // One moment per move: a mistake outweighs anything good about the same move.
    const [chosen] = candidates.sort(
      (first, second) =>
        (first.tone === second.tone ? 0 : first.tone === 'mistake' ? -1 : 1) ||
        byMostSevere(first, second),
    );
    if (!chosen) return;
    (chosen.tone === 'mistake' ? mistakes : goodMoments).push(chosen);
  });

  return {
    mistakes: mistakes
      .sort(byMostSevere)
      .slice(0, MAXIMUM_MISTAKES)
      .sort((first, second) => first.ply - second.ply)
      .map(withoutRanking),
    goodMoment: goodMoments.sort(byMostSevere).map(withoutRanking)[0] ?? null,
  };
}
