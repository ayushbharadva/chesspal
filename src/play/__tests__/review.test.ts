import { INITIAL_POSITION, lineFromSan } from '@/chess';
import { reviewGame } from '@/play/review';

function review(san: string[], playerColor: 'w' | 'b' = 'w') {
  return reviewGame({ moves: lineFromSan(san), playerColor, startFen: INITIAL_POSITION });
}

describe('game review', () => {
  it('reviews a game from a won position, numbering moves from it', () => {
    const backRank = '6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 34';
    expect(
      reviewGame({ moves: ['a1a8'], playerColor: 'w', startFen: backRank }).goodMoment,
    ).toMatchObject({ kind: 'checkmate', moveNumber: 34 });
    const blackFirst = 'r5k1/5ppp/8/8/8/8/5PPP/6K1 b - - 0 1';
    expect(
      reviewGame({ moves: ['a8a7', 'g1f1'], playerColor: 'b', startFen: blackFirst }).mistakes,
    ).toMatchObject([{ kind: 'missed-mate', moveNumber: 1 }]);
  });

  it('finds nothing to say about a quiet game', () => {
    expect(review(['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5'])).toEqual({
      mistakes: [],
      goodMoment: null,
    });
  });

  it('points out a move that let the computer checkmate', () => {
    const { mistakes } = review(['f3', 'e5', 'g4', 'Qh4#']);
    expect(mistakes).toEqual([
      {
        kind: 'allowed-mate',
        tone: 'mistake',
        moveNumber: 2,
        fen: 'rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq - 0 2',
        arrow: ['d8', 'h4'],
        square: null,
        text: 'This let the computer checkmate you.',
      },
    ]);
  });

  it('points out a missed checkmate in one', () => {
    const { mistakes } = review(['e4', 'e5', 'Bc4', 'Nc6', 'Qh5', 'Nf6', 'Qf3', 'Nd4']);
    expect(mistakes).toHaveLength(1);
    expect(mistakes[0]).toMatchObject({
      kind: 'missed-mate',
      moveNumber: 4,
      arrow: ['h5', 'f7'],
      text: 'You had checkmate: Queen captures on f7.',
    });
  });

  it('points out a piece lost for nothing', () => {
    const { mistakes } = review(['e4', 'e5', 'Bc4', 'Nf6', 'Bxf7+', 'Kxf7']);
    expect(mistakes).toEqual([
      expect.objectContaining({
        kind: 'lost-piece',
        moveNumber: 3,
        arrow: ['e8', 'f7'],
        square: 'f7',
        text: 'Your bishop on f7 was taken, and nothing could take back.',
      }),
    ]);
  });

  it('does not count a fair trade as a lost piece', () => {
    expect(review(['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Bxc6', 'dxc6']).mistakes).toEqual([]);
  });

  it('points out a free piece once, not on every move it stays free', () => {
    const { mistakes } = review(['e4', 'Nc6', 'Nf3', 'Nd4', 'a3', 'a6', 'h3', 'a5']);
    expect(mistakes).toEqual([
      expect.objectContaining({
        kind: 'missed-piece',
        moveNumber: 3,
        arrow: ['f3', 'd4'],
        square: 'd4',
        text: 'The knight on d4 was free to take.',
      }),
    ]);
  });

  it('praises a piece won for free', () => {
    expect(review(['e4', 'Nc6', 'Nf3', 'Nd4', 'Nxd4'])).toEqual({
      mistakes: [],
      goodMoment: expect.objectContaining({
        kind: 'won-piece',
        tone: 'good',
        moveNumber: 3,
        square: 'd4',
        text: 'You won a knight for free.',
      }),
    });
  });

  it('does not call taking back after a trade free', () => {
    // The queen took only a pawn, so taking it is free; after it takes a bishop, it is a trade.
    expect(
      review(['e4', 'd5', 'Nc3', 'dxe4', 'Nxe4', 'Qd5', 'Nc3', 'Qxg2', 'Bxg2']).goodMoment,
    ).toMatchObject({ text: 'You won a queen for free.' });
    expect(
      review(['e4', 'd5', 'exd5', 'Qxd5', 'Nc3', 'Qe5+', 'Be2', 'Qxe2+', 'Qxe2']).goodMoment,
    ).toBeNull();
  });

  it('praises the checkmate above anything else', () => {
    expect(review(['e4', 'e5', 'Bc4', 'Nc6', 'Qh5', 'Nf6', 'Qxf7#'])).toEqual({
      mistakes: [],
      goodMoment: expect.objectContaining({
        kind: 'checkmate',
        moveNumber: 4,
        arrow: ['h5', 'f7'],
        square: 'e8',
        text: 'Checkmate! Well played.',
      }),
    });
  });

  it('reviews the moves of a player with Black', () => {
    const { mistakes, goodMoment } = review(['f3', 'e5', 'g4', 'a6'], 'b');
    expect(mistakes).toEqual([
      expect.objectContaining({
        kind: 'missed-mate',
        moveNumber: 2,
        text: 'You had checkmate: Queen to h4.',
      }),
    ]);
    expect(goodMoment).toBeNull();
    expect(review(['f3', 'e5', 'g4', 'Qh4#'], 'b').goodMoment).toMatchObject({ kind: 'checkmate' });
  });

  it('keeps the three most serious mistakes, in game order', () => {
    // Bishop, queen, knight and bishop are each lost for nothing; the second bishop is left out.
    const { mistakes } = review([
      'e4',
      'e5',
      'Ba6',
      'Nxa6',
      'Qg4',
      'd5',
      'Qxg7',
      'Bxg7',
      'Nf3',
      'Bg4',
      'Ng5',
      'Qxg5',
      'Nc3',
      'Qe7',
      'd3',
      'Nc5',
      'Bh6',
      'Bxh6',
    ]);
    expect(mistakes.map((moment) => `${moment.moveNumber} ${moment.text}`)).toEqual([
      '2 Your bishop on a6 was taken, and nothing could take back.',
      '4 Your queen on g7 was taken, and nothing could take back.',
      '6 Your knight on g5 was taken, and nothing could take back.',
    ]);
  });

  it('shows one moment per move', () => {
    // 3. Ba6 both leaves the knight on d4 free and gives away the bishop.
    const { mistakes } = review(['e4', 'Nc6', 'Nf3', 'Nd4', 'Ba6', 'bxa6']);
    expect(mistakes).toEqual([expect.objectContaining({ kind: 'lost-piece', moveNumber: 3 })]);
  });
});
