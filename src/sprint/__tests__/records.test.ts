import { practiceDates } from '@/progress/activity';
import { useProgressStore } from '@/progress/store';
import { emptyProgress } from '@/progress/types';
import {
  addSprintRecord,
  bestScore,
  KEPT_SPRINTS,
  PRACTICE_SOLVES,
  type SprintRecord,
  sprintRecordFor,
} from '@/sprint/records';
import { type SprintRun, startSprint, timeUp } from '@/sprint/sprint';
import { decodeProgress, validProgress } from '@/storage/schema';
import { dateKey } from '@/utils/date-key';

const state = useProgressStore.getState;

function finished(solved: number, changes: Partial<SprintRun> = {}): SprintRun {
  return { ...timeUp(startSprint()), solved, ...changes };
}

beforeEach(() => useProgressStore.setState({ ...emptyProgress(), hydrated: true }));

describe('sprint records', () => {
  it('records a finished run with its score and why it ended', () => {
    const now = new Date('2026-12-08T10:03:00Z');
    const run = finished(12, { mistakes: 3, endReason: 'mistakes' });
    expect(sprintRecordFor(run, now)).toEqual({
      id: run.id,
      score: 12,
      mistakes: 3,
      endReason: 'mistakes',
      dateKey: dateKey(now),
      finishedAt: now.toISOString(),
    });
    expect(() => sprintRecordFor(startSprint())).toThrow();
  });

  it('keeps each run once, only the latest runs, and the best score', () => {
    expect(bestScore([])).toBeNull();
    const records = Array.from({ length: KEPT_SPRINTS + 5 }, (_, index) =>
      sprintRecordFor({ ...finished(index % 20), id: `run-${index}` }),
    ).reduce<SprintRecord[]>(addSprintRecord, []);
    expect(records).toHaveLength(KEPT_SPRINTS);
    expect(records[0].id).toBe('run-5');
    expect(addSprintRecord(records, records.at(-1)!)).toHaveLength(KEPT_SPRINTS);
    expect(bestScore(records)).toBe(19);
  });

  it('saves a finished run once in the store and ignores one still going', () => {
    state().recordSprint(startSprint());
    expect(state().sprintRuns).toEqual([]);
    const run = finished(7);
    state().recordSprint(run);
    state().recordSprint(run);
    expect(state().sprintRuns).toEqual([expect.objectContaining({ id: run.id, score: 7 })]);
  });

  it('keeps the all-time best after its run is dropped', () => {
    expect(state().sprintBest).toBeNull();
    state().recordSprint(finished(3));
    expect(state().sprintBest).toBe(3);
    state().recordSprint(finished(25));
    for (let index = 0; index < KEPT_SPRINTS; index++) state().recordSprint(finished(4));
    expect(bestScore(state().sprintRuns)).toBe(4);
    expect(state().sprintBest).toBe(25);
  });

  it('counts a run as a practice day once enough puzzles are solved', () => {
    state().recordSprint(finished(PRACTICE_SOLVES - 1));
    expect(practiceDates({ sprintRuns: state().sprintRuns })).toEqual([]);
    state().recordSprint(finished(PRACTICE_SOLVES));
    expect(practiceDates({ sprintRuns: state().sprintRuns })).toEqual([dateKey()]);
  });

  it('loads saves from before sprints with no runs and rejects malformed ones', () => {
    const { sprintRuns: _runs, sprintBest: _best, ...older } = emptyProgress();
    const loaded = decodeProgress(JSON.stringify({ state: older, version: 1 })).state;
    expect(loaded.sprintRuns).toEqual([]);
    expect(loaded.sprintBest).toBeNull();
    state().recordSprint(finished(9));
    const saved = state().sprintRuns[0];
    const withRuns = { ...emptyProgress(), sprintRuns: [saved] };
    expect(
      decodeProgress(JSON.stringify({ state: withRuns, version: 1 })).state.sprintRuns,
    ).toEqual([saved]);
    const broken: Partial<Record<keyof SprintRecord, unknown>>[] = [
      { id: 4 },
      { score: -1 },
      { score: 2.5 },
      { mistakes: 4 },
      { endReason: 'quit' },
      { dateKey: '2026-13-01' },
      { finishedAt: 'yesterday' },
    ];
    for (const change of broken)
      expect(validProgress({ ...emptyProgress(), sprintRuns: [{ ...saved, ...change }] })).toBe(
        false,
      );
    expect(validProgress({ ...emptyProgress(), sprintBest: -2 })).toBe(false);
    // A save with runs but no best yet takes the best of its runs.
    const { sprintBest: _unset, ...runsOnly } = withRuns;
    expect(decodeProgress(JSON.stringify({ state: runsOnly, version: 1 })).state.sprintBest).toBe(
      9,
    );
  });
});
