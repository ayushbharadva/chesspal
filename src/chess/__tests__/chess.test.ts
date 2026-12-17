import {
  canAvoidMateInOne,
  canKeepSafe,
  checkingSquares,
  classifyMove,
  describeMove,
  drawReason,
  freeCaptures,
  gameStatus,
  isDrillPosition,
  isSquareAttacked,
  INITIAL_POSITION,
  legalMoves,
  lineFromSan,
  matingMoves,
  playDrillMove,
  playMove,
  positionAfter,
  readPosition,
} from '@/chess';

describe('chess rules adapter', () => {
  it('rejects illegal moves and preserves the input position', () => {
    expect(() => playMove(INITIAL_POSITION, 'e2e5')).toThrow();
    expect(readPosition(INITIAL_POSITION).pieces).toHaveLength(32);
    expect(legalMoves(INITIAL_POSITION)).toHaveLength(20);
  });

  it('changes turns and converts a sourced opening line', () => {
    const moves = lineFromSan(['e4', 'e5', 'Nf3', 'Nc6', 'Bc4']);
    expect(moves).toEqual(['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4']);
    expect(readPosition(positionAfter(INITIAL_POSITION, moves)).turn).toBe('b');
    expect(describeMove(INITIAL_POSITION, 'g1f3')).toBe('Knight to f3');
  });

  it('recognizes checkmate and stalemate', () => {
    const mate = positionAfter(INITIAL_POSITION, lineFromSan(['f3', 'e5', 'g4', 'Qh4#']));
    expect(readPosition(mate).checkmate).toBe(true);
    expect(readPosition('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1').stalemate).toBe(true);
  });

  it('handles castling and disallows castling through check', () => {
    expect(playMove('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1', 'e1g1').san).toBe('O-O');
    expect(() => playMove('r3k2r/8/8/8/2b5/8/8/R3K2R w KQkq - 0 1', 'e1g1')).toThrow();
  });

  it('handles en passant only while the opportunity is available', () => {
    const fen = positionAfter(INITIAL_POSITION, lineFromSan(['e4', 'a6', 'e5', 'd5']));
    expect(playMove(fen, 'e5d6').captured).toBe('p');
    const expired = positionAfter(fen, ['g1f3', 'a6a5']);
    expect(() => playMove(expired, 'e5d6')).toThrow();
  });

  it('allows all promotion choices and requires an explicit choice', () => {
    const fen = '7k/P7/8/8/8/8/8/7K w - - 0 1';
    expect(legalMoves(fen, 'a7').map((move) => move.promotion)).toEqual(
      expect.arrayContaining(['q', 'r', 'b', 'n']),
    );
    expect(playMove(fen, 'a7a8n').san).toContain('=N');
    expect(() => playMove(fen, 'a7a8')).toThrow();
  });
});

describe('classifyMove', () => {
  const classify = (fen: string, uci: string) => classifyMove(fen, playMove(fen, uci).fen);
  const afterMoves = (...moves: string[]) => positionAfter(INITIAL_POSITION, moves);

  it('names ordinary moves, including castling and promotion', () => {
    expect(classify(INITIAL_POSITION, 'e2e4')).toBe('move');
    expect(classify('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1', 'e1g1')).toBe('move');
    expect(classify('8/P7/8/8/8/8/8/1k1K4 w - - 0 1', 'a7a8q')).toBe('move');
  });

  it('names captures, including en passant and capturing promotion', () => {
    expect(classify(afterMoves('e2e4', 'd7d5'), 'e4d5')).toBe('capture');
    expect(classify(afterMoves('e2e4', 'a7a6', 'e4e5', 'd7d5'), 'e5d6')).toBe('capture');
    expect(classify('1n6/P7/8/8/8/8/8/1k1K4 w - - 0 1', 'a7b8n')).toBe('capture');
  });

  it('puts check and checkmate above a capture', () => {
    expect(classify('4k3/8/8/8/8/8/8/R3K3 w - - 0 1', 'a1a8')).toBe('check');
    expect(classify('r3k3/8/8/8/8/8/8/R3K3 w - - 0 1', 'a1a8')).toBe('check');
    expect(classify(afterMoves('f2f3', 'e7e5', 'g2g4'), 'd8h4')).toBe('checkmate');
  });
});

describe('drill boards', () => {
  it('plays a lone piece without kings and keeps the turn with it', () => {
    const fen = '8/8/8/8/8/8/4R3/8 w - - 0 1';
    expect(isDrillPosition(fen)).toBe(true);
    expect(isDrillPosition(INITIAL_POSITION)).toBe(false);
    expect(legalMoves(fen)).toHaveLength(14);
    const after = playDrillMove(fen, 'e2e7');
    expect(after.fen).toBe('8/4R3/8/8/8/8/8/8 w - - 0 1');
    expect(legalMoves(after.fen, 'e7').length).toBeGreaterThan(0);
  });

  it('still refuses illegal moves on a drill board', () => {
    expect(() => playDrillMove('8/8/8/8/3p4/8/4R3/8 w - - 0 1', 'e2d3')).toThrow();
  });

  it('finds attacked squares and the pieces giving check', () => {
    const fen = '8/8/8/3p4/4P3/8/8/8 w - - 0 1';
    expect(isSquareAttacked(fen, 'e4', 'b')).toBe(true);
    expect(isSquareAttacked(fen, 'e5', 'b')).toBe(false);
    expect(checkingSquares('4k3/8/8/1B6/8/8/8/R3K3 b - - 0 1')).toEqual(['b5']);
    expect(checkingSquares(INITIAL_POSITION)).toEqual([]);
  });

  it('names a draw by the rules', () => {
    expect(drawReason('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1')).toBe('stalemate');
    expect(drawReason('8/8/4k3/8/8/2K5/8/8 w - - 0 1')).toBe('material');
    expect(drawReason(INITIAL_POSITION)).toBeNull();
  });

  it('reports a game in progress and whose turn it is', () => {
    expect(gameStatus([])).toEqual({
      fen: INITIAL_POSITION,
      turn: 'w',
      reason: null,
      winner: null,
    });
    expect(gameStatus(['e2e4'])).toMatchObject({ turn: 'b', reason: null, winner: null });
  });

  it('ends a game by checkmate, stalemate or repetition', () => {
    expect(gameStatus(lineFromSan(['f3', 'e5', 'g4', 'Qh4#']))).toMatchObject({
      reason: 'checkmate',
      winner: 'b',
    });
    const stalemate = lineFromSan(
      ['e3', 'a5', 'Qh5', 'Ra6', 'Qxa5', 'h5', 'h4', 'Rah6', 'Qxc7', 'f6', 'Qxd7+', 'Kf7'].concat([
        'Qxb7',
        'Qd3',
        'Qxb8',
        'Qh7',
        'Qxc8',
        'Kg6',
        'Qe6',
      ]),
    );
    expect(gameStatus(stalemate)).toMatchObject({ reason: 'stalemate', winner: null });
    const shuffle = ['g1f3', 'g8f6', 'f3g1', 'f6g8'];
    expect(gameStatus(shuffle).reason).toBeNull();
    expect(gameStatus([...shuffle, ...shuffle])).toMatchObject({
      reason: 'repetition',
      winner: null,
    });
  });

  it('plays a game from any starting position', () => {
    const backRank = '6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1';
    expect(gameStatus([], backRank)).toMatchObject({ fen: backRank, turn: 'w', reason: null });
    expect(gameStatus(['a1a8'], backRank)).toMatchObject({ reason: 'checkmate', winner: 'w' });
    // The position's own move counters carry on, so the 50-move rule can end it.
    expect(gameStatus(['a1a2'], '8/8/4k3/8/8/2K5/8/R7 w - - 99 60').reason).toBe('fifty');
    const blackFirst = '4k3/8/8/8/8/8/8/R3K3 b - - 0 1';
    const shuffle = ['e8d8', 'e1d1', 'd8e8', 'd1e1'];
    expect(gameStatus([...shuffle, ...shuffle], blackFirst).reason).toBe('repetition');
  });

  it('rejects malformed and illegal game moves', () => {
    expect(() => gameStatus(['e2-e4'])).toThrow('Invalid move format');
    expect(() => gameStatus(['e2e5'])).toThrow();
  });

  it('lists checkmating moves and captures nothing can take back', () => {
    const scholar = positionAfter(
      INITIAL_POSITION,
      lineFromSan(['e4', 'e5', 'Bc4', 'Nc6', 'Qh5', 'Nf6']),
    );
    expect(matingMoves(scholar)).toEqual(['h5f7']);
    expect(matingMoves(INITIAL_POSITION)).toEqual([]);

    const knightLeftAlone = positionAfter(
      INITIAL_POSITION,
      lineFromSan(['e4', 'Nc6', 'Nf3', 'Nd4']),
    );
    expect(freeCaptures(knightLeftAlone)).toEqual([{ move: 'f3d4', square: 'd4', piece: 'n' }]);
    // The queen on d8 takes back on d5.
    expect(freeCaptures(positionAfter(INITIAL_POSITION, lineFromSan(['e4', 'd5'])))).toEqual([]);
  });

  it('knows when no move stops a checkmate in one', () => {
    expect(canAvoidMateInOne(INITIAL_POSITION)).toBe(true);
    // Both the king step and the pawn push allow Ra8 mate.
    expect(canAvoidMateInOne('7k/8/6K1/8/1p6/8/8/R7 b - - 0 1')).toBe(false);
  });

  it('knows when some other move keeps every valuable piece safe', () => {
    const queenAndKnight = '4k3/8/8/4n3/8/8/8/3QK3 w - - 0 1';
    expect(canKeepSafe(queenAndKnight, 3, 'd1d3')).toBe(true);
    // The knight checks the king and attacks the queen, so every move loses the queen.
    const fork = '4k3/8/8/8/8/Q7/2n5/4K3 w - - 0 1';
    expect(canKeepSafe(fork, 9, 'e1f2')).toBe(false);
    // A defended piece is not free: the pawn on a2 can take back on b3.
    const defended = '4k3/8/8/8/2p5/1N6/P7/4K3 w - - 0 1';
    expect(canKeepSafe(defended, 3, 'e1e2')).toBe(true);
  });
});
