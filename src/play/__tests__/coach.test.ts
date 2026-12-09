import { INITIAL_POSITION, lineFromSan, playMove } from '@/chess';
import { coachWarning } from '@/play/coach';

/** The position after these moves from the start. */
function after(san: string[]) {
  return lineFromSan(san).reduce((fen, move) => playMove(fen, move).fen, INITIAL_POSITION);
}

// White's rook can mate on a8; a black knight on c3 covers a2.
const backRankWithKnight = '6k1/5ppp/8/8/8/2n5/5PPP/R5K1 w - - 0 1';

describe('the coach', () => {
  it('stays quiet about an ordinary move', () => {
    expect(coachWarning(after(['e4', 'e5']), 'g1f3')).toBeNull();
  });

  it('warns about a move that lets the computer checkmate', () => {
    expect(coachWarning(after(['f3', 'e5']), 'g2g4')).toEqual({
      kind: 'allows-mate',
      key: 'allows-mate',
      text: 'This lets the computer checkmate you.',
      square: null,
    });
  });

  it('warns about a piece left free, and marks it', () => {
    const queenAndKnight = '4k3/8/8/4n3/8/8/8/3QK3 w - - 0 1';
    expect(coachWarning(queenAndKnight, 'd1d3')).toEqual({
      kind: 'free-piece',
      key: 'free-piece q d3',
      text: 'Your queen on d3 can be taken for free.',
      square: 'd3',
    });
  });

  it('says nothing when the piece can be taken back, or is only a pawn', () => {
    const knightAndPawns = '4k3/8/8/8/2p5/8/P7/2N1K3 w - - 0 1';
    expect(coachWarning(knightAndPawns, 'c1b3')).toBeNull();
    expect(coachWarning(knightAndPawns, 'c1d3')).toMatchObject({
      text: 'Your knight on d3 can be taken for free.',
    });
    expect(coachWarning(after(['e4', 'd5']), 'g1f3')).toBeNull();
  });

  it('says nothing when no move could have saved the piece', () => {
    // The knight checks the king and attacks the queen: the queen is lost whatever White does.
    const fork = '4k3/8/8/8/8/Q7/2n5/4K3 w - - 0 1';
    expect(coachWarning(fork, 'e1f2')).toBeNull();
  });

  it('calls taking something worth more a trade, not a mistake', () => {
    const bishopTakesRook = '4k3/5r2/8/8/2B5/8/8/4K3 w - - 0 1';
    expect(coachWarning(bishopTakesRook, 'c4f7')).toBeNull();
  });

  it('points out a missed checkmate without giving it away', () => {
    const backRank = '6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1';
    expect(coachWarning(backRank, 'g2g3')).toEqual({
      kind: 'missed-mate',
      key: 'missed-mate a1a8',
      text: 'You had a checkmate. Look again.',
      square: null,
    });
  });

  it('says nothing when the move is checkmate', () => {
    expect(coachWarning(backRankWithKnight, 'a1a8')).toBeNull();
  });

  it('gives the most serious warning first, then the next once one is dismissed', () => {
    const first = coachWarning(backRankWithKnight, 'a1a2');
    expect(first).toMatchObject({
      kind: 'free-piece',
      text: 'Your rook on a2 can be taken for free.',
    });
    expect(coachWarning(backRankWithKnight, 'a1a2', new Set([first!.key]))).toMatchObject({
      kind: 'missed-mate',
    });
    expect(
      coachWarning(backRankWithKnight, 'a1a2', new Set([first!.key, 'missed-mate a1a8'])),
    ).toBeNull();
  });

  it('never lets a checkmate warning be dismissed', () => {
    expect(coachWarning(after(['f3', 'e5']), 'g2g4', new Set(['allows-mate']))).toMatchObject({
      kind: 'allows-mate',
    });
  });
});
