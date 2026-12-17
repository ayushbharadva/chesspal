import { gameStatus } from '../../src/chess';
import { computerMove } from '../../src/chess/engine';
import { type PuzzleLevel } from '../../src/content/types';
import { ENGINE_SETTINGS } from '../../src/play/strengths';

/** Plays each strength against the one above it, to check every step up is stronger and fast enough. */
const gamesPerPair = Number(process.argv[2] ?? 10);
/** A game still going after this many moves by both sides is counted as a draw. */
const maximumPlies = 200;
const slowestMoveMs: Partial<Record<PuzzleLevel, number>> = {};

function playGame(white: PuzzleLevel, black: PuzzleLevel) {
  const moves: string[] = [];
  for (;;) {
    const status = gameStatus(moves);
    if (status.reason) return status.winner;
    if (moves.length >= maximumPlies) return null;
    const strength = status.turn === 'w' ? white : black;
    const started = performance.now();
    moves.push(computerMove(status.fen, ENGINE_SETTINGS[strength]));
    const elapsed = performance.now() - started;
    slowestMoveMs[strength] = Math.max(slowestMoveMs[strength] ?? 0, elapsed);
  }
}

const strengths: PuzzleLevel[] = [1, 2, 3, 4, 5];
for (const lower of strengths.slice(0, -1)) {
  const higher = (lower + 1) as PuzzleLevel;
  let lowerPoints = 0;
  for (let game = 0; game < gamesPerPair; game++) {
    const lowerIsWhite = game % 2 === 0;
    const winner = lowerIsWhite ? playGame(lower, higher) : playGame(higher, lower);
    if (winner === null) lowerPoints += 0.5;
    else if ((winner === 'w') === lowerIsWhite) lowerPoints += 1;
  }
  const higherShare = Math.round(((gamesPerPair - lowerPoints) / gamesPerPair) * 100);
  console.log(
    `Strength ${higher} against ${lower}: scores ${higherShare}% over ${gamesPerPair} games`,
  );
}
for (const strength of strengths)
  console.log(`Strength ${strength}: slowest move ${Math.round(slowestMoveMs[strength] ?? 0)} ms`);
