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
  return { ...timeUp(startSprint(changes.mode ?? '3m')), solved, ...changes };
}

beforeEach(() => useProgressStore.setState({ ...emptyProgress(), hydrated: true }));

describe('sprint records', () => {
  it('records a finished run with its score and why it ended', () => {
    const now = new Date('2026-12-08T10:03:00Z');
    const run = finished(12, { mode: '1m', mistakes: 3, endReason: 'mistakes' });
    expect(sprintRecordFor(run, now)).toEqual({
      id: run.id,
      mode: '1m',
      score: 12,
      mistakes: 3,
      endReason: 'mistakes',
      dateKey: dateKey(now),
      finishedAt: now.toISOString(),
    });
    expect(() => sprintRecordFor(startSprint('3m'))).toThrow();
  });

  it('keeps each run once, only the latest runs, and the best score in each mode', () => {
    expect(bestScore([], '3m')).toBeNull();
    const records = Array.from({ length: KEPT_SPRINTS + 5 }, (_, index) =>
      sprintRecordFor({ ...finished(index % 20), id: `run-${index}` }),
    ).reduce<SprintRecord[]>(addSprintRecord, []);
    expect(records).toHaveLength(KEPT_SPRINTS);
    expect(records[0].id).toBe('run-5');
    expect(addSprintRecord(records, records.at(-1)!)).toHaveLength(KEPT_SPRINTS);
    expect(bestScore(records, '3m')).toBe(19);
    expect(bestScore(records, '1m')).toBeNull();
    const oneMinute = sprintRecordFor(finished(30, { mode: '1m', id: 'quick' }));
    expect(bestScore([...records, oneMinute], '1m')).toBe(30);
    expect(bestScore([...records, oneMinute], '3m')).toBe(19);
  });

  it('saves a finished run once in the store and ignores one still going', () => {
    state().recordSprint(startSprint('3m'));
    expect(state().sprintRuns).toEqual([]);
    const run = finished(7);
    state().recordSprint(run);
    state().recordSprint(run);
    expect(state().sprintRuns).toEqual([expect.objectContaining({ id: run.id, score: 7 })]);
  });

  it("keeps each mode's all-time best after its run is dropped, and the mode last picked", () => {
    expect(state().sprintBests).toEqual({});
    expect(state().sprintMode).toBe('3m');
    state().recordSprint(finished(3));
    state().recordSprint(finished(8, { mode: 'untimed' }));
    expect(state().sprintBests).toEqual({ '3m': 3, untimed: 8 });
    state().recordSprint(finished(25));
    for (let index = 0; index < KEPT_SPRINTS; index++) state().recordSprint(finished(4));
    expect(bestScore(state().sprintRuns, '3m')).toBe(4);
    expect(state().sprintBests).toEqual({ '3m': 25, untimed: 8 });
    state().setSprintMode('5m');
    expect(state().sprintMode).toBe('5m');
  });

  it('counts a run as a practice day once enough puzzles are solved', () => {
    state().recordSprint(finished(PRACTICE_SOLVES - 1));
    expect(practiceDates({ sprintRuns: state().sprintRuns })).toEqual([]);
    state().recordSprint(finished(PRACTICE_SOLVES));
    expect(practiceDates({ sprintRuns: state().sprintRuns })).toEqual([dateKey()]);
  });

  it('loads saves from before sprints with no runs and rejects malformed ones', () => {
    const { sprintRuns: _runs, sprintBests: _bests, sprintMode: _mode, ...older } = emptyProgress();
    const loaded = decodeProgress(JSON.stringify({ state: older, version: 1 })).state;
    expect(loaded.sprintRuns).toEqual([]);
    expect(loaded.sprintBests).toEqual({});
    expect(loaded.sprintMode).toBe('3m');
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
      { mode: '4m' },
      { dateKey: '2026-13-01' },
      { finishedAt: 'yesterday' },
    ];
    for (const change of broken)
      expect(validProgress({ ...emptyProgress(), sprintRuns: [{ ...saved, ...change }] })).toBe(
        false,
      );
    expect(validProgress({ ...emptyProgress(), sprintBests: { '3m': -2 } })).toBe(false);
    expect(validProgress({ ...emptyProgress(), sprintBests: { '4m': 2 } })).toBe(false);
    expect(validProgress({ ...emptyProgress(), sprintMode: 'fast' })).toBe(false);
  });

  it('upgrades a save from before modes: its runs and its best were 3 minutes', () => {
    state().recordSprint(finished(9));
    const { mode: _mode, ...oldRun } = state().sprintRuns[0];
    const {
      sprintBests: _bests,
      sprintMode: _picked,
      ...rest
    } = { ...emptyProgress(), sprintRuns: [oldRun as SprintRecord] };
    const upgrade = (extra: object) =>
      decodeProgress(JSON.stringify({ state: { ...rest, ...extra }, version: 1 })).state;
    expect(validProgress({ ...rest, sprintBest: -2 })).toBe(false);
    const withBest = upgrade({ sprintBest: 14 });
    expect(withBest.sprintRuns[0].mode).toBe('3m');
    expect(withBest.sprintBests).toEqual({ '3m': 14 });
    expect(withBest).not.toHaveProperty('sprintBest');
    // A save with runs but no best yet takes the best of its runs.
    expect(upgrade({}).sprintBests).toEqual({ '3m': 9 });
    expect(upgrade({ sprintBest: null, sprintRuns: [] }).sprintBests).toEqual({});
  });
});
