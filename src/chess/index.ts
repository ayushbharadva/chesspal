import { Chess, type Square as LibrarySquare } from 'chess.js';

export type Square = LibrarySquare;
export type ChessColor = 'w' | 'b';
export type PieceType = 'p' | 'n' | 'b' | 'r' | 'q' | 'k';
export type Promotion = 'q' | 'r' | 'b' | 'n';

export const INITIAL_POSITION = new Chess().fen();
export const PIECE_NAMES: Record<PieceType, string> = {
  p: 'pawn',
  n: 'knight',
  b: 'bishop',
  r: 'rook',
  q: 'queen',
  k: 'king',
};

/** What each piece is worth in pawns; the king is never traded. */
export const PIECE_VALUES: Record<PieceType, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

export interface BoardPiece {
  square: Square;
  type: PieceType;
  color: ChessColor;
}

/** Drill boards, such as a lone rook collecting stars, may have no kings; full games must. */
function openGame(fen: string) {
  const board = fen.split(' ')[0];
  return board.includes('K') && board.includes('k')
    ? new Chess(fen)
    : new Chess(fen, { skipValidation: true });
}

export function isDrillPosition(fen: string) {
  const board = fen.split(' ')[0];
  return !board.includes('K') || !board.includes('k');
}

export function readPosition(fen: string) {
  const game = openGame(fen);
  return {
    pieces: game
      .board()
      .flat()
      .filter((piece): piece is NonNullable<typeof piece> => piece !== null),
    turn: game.turn() as ChessColor,
    inCheck: game.isCheck(),
    checkmate: game.isCheckmate(),
    stalemate: game.isStalemate(),
  };
}

export function legalMoves(fen: string, square?: Square) {
  const game = openGame(fen);
  return game.moves({ verbose: true, ...(square ? { square } : {}) }).map((move) => ({
    from: move.from as Square,
    to: move.to as Square,
    promotion: move.promotion as Promotion | undefined,
    uci: `${move.from}${move.to}${move.promotion ?? ''}`,
    san: move.san,
  }));
}

export function playMove(fen: string, uci: string) {
  if (!/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(uci)) throw new Error('Invalid move format');
  const game = openGame(fen);
  const move = game.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
  return {
    fen: game.fen(),
    from: move.from as Square,
    to: move.to as Square,
    san: move.san,
    piece: move.piece as PieceType,
    captured: move.captured as PieceType | undefined,
    checkmate: game.isCheckmate(),
    inCheck: game.isCheck(),
    stalemate: game.isStalemate(),
  };
}

/** Plays a move on a drill board and gives the turn back to the mover, whose pieces move alone. */
export function playDrillMove(fen: string, uci: string) {
  const result = playMove(fen, uci);
  return { ...result, fen: withTurn(result.fen, readPosition(fen).turn) };
}

/** The same position with `color` to move, as when asking what that side could do next. */
export function withTurn(fen: string, color: ChessColor) {
  const [board, , castling] = fen.split(' ');
  return `${board} ${color} ${castling} - 0 1`;
}

/** Whether any piece of `color` attacks the square. */
export function isSquareAttacked(fen: string, square: Square, color: ChessColor) {
  return openGame(fen).isAttacked(square, color);
}

/** Squares of the pieces giving check to the side to move. */
export function checkingSquares(fen: string) {
  const game = openGame(fen);
  const king = game
    .board()
    .flat()
    .find((piece) => piece?.type === 'k' && piece.color === game.turn());
  if (!king || !game.isCheck()) return [];
  return game.attackers(king.square, game.turn() === 'w' ? 'b' : 'w') as Square[];
}

/** Why the position is a draw by itself (stalemate, too little material, 50 moves), or null. */
export function drawReason(fen: string) {
  const game = openGame(fen);
  if (game.isStalemate()) return 'stalemate';
  if (game.isInsufficientMaterial()) return 'material';
  if (game.isDrawByFiftyMoves()) return 'fifty';
  return null;
}

/**
 * Plays each listed move on one board, reads it, and takes it back.
 * Short move names are filtered first because full move details are several times slower to list.
 */
function tryMoves<Result>(
  fen: string,
  keep: (san: string) => boolean,
  read: (game: Chess, move: ReturnType<Chess['move']>) => Result | null,
) {
  const game = openGame(fen);
  return game
    .moves()
    .filter(keep)
    .flatMap((san) => {
      const move = game.move(san);
      const result = read(game, move);
      game.undo();
      return result === null ? [] : [result];
    });
}

/** Every legal move that checkmates, in UCI. */
export function matingMoves(fen: string) {
  return tryMoves(
    fen,
    (san) => san.endsWith('#'),
    (_game, move) => move.lan,
  );
}

/** Captures after which no enemy piece attacks the square, so nothing can take back. */
export function freeCaptures(fen: string) {
  return tryMoves(
    fen,
    (san) => san.includes('x'),
    (game, move) =>
      game.isAttacked(move.to, game.turn())
        ? null
        : { move: move.lan, square: move.to as Square, piece: move.captured as PieceType },
  );
}

/** Whether the side to move can take a piece worth `value` or more with nothing able to take back. */
function hasFreeCapture(game: Chess, value: number) {
  const taker = game.turn();
  // Only pieces that are attacked can be taken, so most positions need no moves played.
  const targets = game
    .board()
    .flat()
    .filter(
      (piece): piece is NonNullable<typeof piece> =>
        piece !== null && piece.color !== taker && PIECE_VALUES[piece.type as PieceType] >= value,
    );
  return targets.some((target) =>
    game.attackers(target.square, taker).some((from) => {
      // Playing the capture directly checks it is legal without naming every move, which is slow.
      try {
        game.move({ from, to: target.square, promotion: 'q' });
      } catch {
        return false;
      }
      const free = !game.isAttacked(target.square, game.turn());
      game.undo();
      return free;
    }),
  );
}

/** Whether the side to move has a move other than `except` after which nothing worth `value` or more is free to take. */
export function canKeepSafe(fen: string, value: number, except: string) {
  const game = openGame(fen);
  return game.moves().some((san) => {
    const move = game.move(san);
    const safe = move.lan !== except && !hasFreeCapture(game, value);
    game.undo();
    return safe;
  });
}

/** Whether the side to move has a move after which the opponent cannot checkmate at once. */
export function canAvoidMateInOne(fen: string) {
  const game = openGame(fen);
  return game.moves().some((san) => {
    game.move(san);
    const safe = !game.moves().some((reply) => reply.endsWith('#'));
    game.undo();
    return safe;
  });
}

export type GameEndReason = 'checkmate' | 'stalemate' | 'material' | 'fifty' | 'repetition';

export interface GameStatus {
  fen: string;
  turn: ChessColor;
  /** Null while the game goes on. */
  reason: GameEndReason | null;
  /** Only a checkmate has a winner. */
  winner: ChessColor | null;
}

/** A game played from `startFen`: where it stands and, once it is over, why and who won. */
export function gameStatus(moves: readonly string[], startFen = INITIAL_POSITION): GameStatus {
  const game = new Chess(startFen);
  for (const move of moves) {
    if (!/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(move)) throw new Error('Invalid move format');
    game.move({ from: move.slice(0, 2), to: move.slice(2, 4), promotion: move[4] });
  }
  const reason: GameEndReason | null = game.isCheckmate()
    ? 'checkmate'
    : game.isStalemate()
      ? 'stalemate'
      : game.isInsufficientMaterial()
        ? 'material'
        : game.isThreefoldRepetition()
          ? 'repetition'
          : game.isDrawByFiftyMoves()
            ? 'fifty'
            : null;
  const turn = game.turn() as ChessColor;
  return {
    fen: game.fen(),
    turn,
    reason,
    winner: reason === 'checkmate' ? (turn === 'w' ? 'b' : 'w') : null,
  };
}

export function positionAfter(fen: string, moves: readonly string[], count = moves.length) {
  if (!Number.isInteger(count) || count < 0 || count > moves.length)
    throw new Error('Invalid line position');
  return moves.slice(0, count).reduce((position, move) => playMove(position, move).fen, fen);
}

export function lineFromSan(moves: readonly string[]) {
  const game = new Chess();
  return moves.map((san) => {
    const move = game.move(san);
    return `${move.from}${move.to}${move.promotion ?? ''}`;
  });
}

export function describeMove(fen: string, move: string) {
  const result = playMove(fen, move);
  if (result.san.startsWith('O-O-O')) return 'Castle on the queenside';
  if (result.san.startsWith('O-O')) return 'Castle on the kingside';
  const piece = PIECE_NAMES[result.piece];
  const promotion = move[4] as Promotion | undefined;
  return `${piece[0].toUpperCase()}${piece.slice(1)} ${result.captured ? 'captures on' : 'to'} ${result.to}${promotion ? `, promote to ${PIECE_NAMES[promotion]}` : ''}`;
}

export type MoveKind = 'move' | 'capture' | 'check' | 'checkmate';

/** What a played move did, most significant first, read from the positions either side of it. */
export function classifyMove(before: string, after: string): MoveKind {
  const previous = readPosition(before);
  const current = readPosition(after);
  if (current.checkmate) return 'checkmate';
  if (current.inCheck) return 'check';
  return current.pieces.length < previous.pieces.length ? 'capture' : 'move';
}
