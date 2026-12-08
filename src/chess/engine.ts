import { ai } from 'js-chess-engine';

import { legalMoves } from '@/chess';

export interface EngineSettings {
  /** The engine's own level. Levels 4 and 5 take seconds a move, too slow for a phone. */
  level: 1 | 2 | 3;
  /** The engine picks any move scoring within this many centipawns of its best one. */
  randomness: number;
}

/**
 * The computer's move in UCI, always one of chess.js's legal moves.
 * If the engine fails or suggests an illegal move, a random legal move keeps the game going.
 */
export function computerMove(fen: string, settings: EngineSettings, random = Math.random) {
  const options = legalMoves(fen);
  if (options.length === 0) throw new Error('No legal moves in this position');
  try {
    const { move } = ai(fen, {
      level: settings.level,
      randomness: settings.randomness,
      play: false,
    });
    const [from, to] = Object.entries(move)[0] ?? [];
    const chosen = `${from}${to}`.toLowerCase();
    // The engine always promotes to a queen and leaves the piece out of its move.
    const legal = options.find((option) => option.uci === chosen || option.uci === `${chosen}q`);
    if (legal) return legal.uci;
  } catch {
    // Fall through to a random legal move.
  }
  return options[Math.floor(random() * options.length)].uci;
}
