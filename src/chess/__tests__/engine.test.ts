import { ai } from 'js-chess-engine';

import { INITIAL_POSITION, legalMoves } from '@/chess';
import { computerMove, type EngineSettings } from '@/chess/engine';

jest.mock('js-chess-engine', () => {
  const actual = jest.requireActual('js-chess-engine');
  return { ...actual, ai: jest.fn(actual.ai) };
});
const engine = jest.mocked(ai);

const POSITIONS = [
  INITIAL_POSITION,
  'r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/2NP1N2/PPP2PPP/R1BQK2R b KQkq - 0 5',
  'r2q1rk1/pp2bppp/2n1pn2/3p4/2PP4/2N1PN2/PP1B1PPP/R2QKB1R w KQ - 0 9',
  '8/5pk1/6p1/8/3R4/6P1/5PK1/3r4 w - - 0 40',
];
const SETTINGS: EngineSettings[] = [
  { level: 1, randomness: 200 },
  { level: 2, randomness: 50 },
  { level: 3, randomness: 0 },
];
const STRONGEST = SETTINGS[2];

describe('computer move', () => {
  it('plays a legal move at every engine level', () => {
    for (const settings of SETTINGS)
      for (const fen of POSITIONS)
        expect(legalMoves(fen).map((option) => option.uci)).toContain(computerMove(fen, settings));
  });

  it('adds the queen to a promotion', () => {
    expect(computerMove('k7/8/8/8/8/8/p7/7K b - - 0 1', STRONGEST)).toBe('a2a1q');
  });

  it('plays a random legal move when the engine suggests an illegal one', () => {
    engine.mockReturnValueOnce({ move: { E2: 'E5' }, board: {} as never });
    expect(computerMove(INITIAL_POSITION, STRONGEST, () => 0)).toBe(
      legalMoves(INITIAL_POSITION)[0].uci,
    );
  });

  it('plays a random legal move when the engine fails', () => {
    engine.mockImplementationOnce(() => {
      throw new Error('Engine failure');
    });
    expect(computerMove(INITIAL_POSITION, STRONGEST, () => 0.99)).toBe(
      legalMoves(INITIAL_POSITION).at(-1)?.uci,
    );
  });

  it('refuses a finished position', () => {
    expect(() => computerMove('7k/6Q1/6K1/8/8/8/8/8 b - - 0 1', STRONGEST)).toThrow();
  });
});
