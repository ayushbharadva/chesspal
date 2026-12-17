import { type SprintEnd, type SprintMode, type SprintRun } from '@/sprint/sprint';
import { dateKey } from '@/utils/date-key';

/** A finished sprint as saved on the phone. */
export interface SprintRecord {
  id: string;
  mode: SprintMode;
  score: number;
  mistakes: number;
  endReason: SprintEnd;
  dateKey: string;
  finishedAt: string;
}

/** Only the most recent runs are kept. */
export const KEPT_SPRINTS = 100;
/** A run counts toward the practice streak once the player has solved this many puzzles. */
export const PRACTICE_SOLVES = 5;

export function sprintRecordFor(run: SprintRun, now = new Date()): SprintRecord {
  if (run.phase !== 'over' || !run.endReason) throw new Error('The sprint is not over');
  return {
    id: run.id,
    mode: run.mode,
    score: run.solved,
    mistakes: run.mistakes,
    endReason: run.endReason,
    dateKey: dateKey(now),
    finishedAt: now.toISOString(),
  };
}

export function addSprintRecord(records: readonly SprintRecord[], record: SprintRecord) {
  if (records.some((item) => item.id === record.id)) return [...records];
  return [...records, record].slice(-KEPT_SPRINTS);
}

/** The highest score among these runs in one mode, or null when there are none. */
export function bestScore(records: readonly SprintRecord[], mode: SprintMode) {
  const scores = records.filter((record) => record.mode === mode).map((record) => record.score);
  return scores.length ? Math.max(...scores) : null;
}

export function sprintCountsAsPractice(record: SprintRecord) {
  return record.score >= PRACTICE_SOLVES;
}
