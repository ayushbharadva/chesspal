import { INITIAL_POSITION, legalMoves } from '@/chess';
import { computerMove } from '@/chess/engine';
import { PUZZLE_LEVELS } from '@/content/types';
import { ENGINE_SETTINGS } from '@/play/strengths';

const MIDDLEGAME = 'r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/2NP1N2/PPP2PPP/R1BQK2R b KQkq - 0 5';
const BACK_RANK_MATE = '6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1';

describe('computer strengths', () => {
  it('play legal moves at every strength', () => {
    for (const strength of PUZZLE_LEVELS)
      for (const fen of [INITIAL_POSITION, MIDDLEGAME])
        expect(legalMoves(fen).map((option) => option.uci)).toContain(
          computerMove(fen, ENGINE_SETTINGS[strength]),
        );
  });

  it('never miss a mate in one from Easy up', () => {
    for (const strength of [2, 3, 4, 5] as const)
      expect(computerMove(BACK_RANK_MATE, ENGINE_SETTINGS[strength])).toBe('a1a8');
  });
});
