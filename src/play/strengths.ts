import { type EngineSettings } from '@/chess/engine';
import { type PuzzleLevel } from '@/content/types';

/** How the computer plays at each strength, named like puzzle levels. Tuned with `npm run play:tune`. */
export const ENGINE_SETTINGS: Record<PuzzleLevel, EngineSettings> = {
  1: { level: 1, randomness: 120 },
  2: { level: 2, randomness: 100 },
  3: { level: 2, randomness: 10 },
  4: { level: 3, randomness: 50 },
  5: { level: 3, randomness: 0 },
};
