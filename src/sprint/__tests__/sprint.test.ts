import { matingMoves } from '@/chess';
import { puzzleById, puzzles } from '@/content';
import {
  currentPuzzle,
  formatClock,
  nextPuzzle,
  pickPuzzle,
  playSprintMove,
  remainingMs,
  SPRINT_MODES,
  sprintModeLabel,
  type SprintRun,
  startSprint,
  targetRating,
  timeUp,
} from '@/sprint/sprint';

/** Always picks the first puzzle that fits, so runs repeat exactly. */
const first = () => 0;
const START = Date.parse('2026-12-08T10:00:00Z');

function runOn(puzzleId: string, changes: Partial<SprintRun> = {}): SprintRun {
  return { ...startSprint('3m', START, first), puzzleIds: [puzzleId], ...changes };
}

describe('puzzle sprint', () => {
  it('aims each puzzle a little higher, starting easy', () => {
    expect([0, 1, 20, 42].map(targetRating)).toEqual([400, 435, 1100, 1870]);
    const run = startSprint('3m', START, first);
    expect(currentPuzzle(run).rating).toBeLessThanOrEqual(450);
    expect(run).toMatchObject({
      mode: '3m',
      deadline: START + 180_000,
      solved: 0,
      mistakes: 0,
      phase: 'solve',
    });
  });

  it('picks near the target, never repeats in a run, and widens the search when it must', () => {
    const picked = pickPuzzle(20, [], first);
    expect(Math.abs(puzzleById[picked].rating - 1100)).toBeLessThanOrEqual(50);
    expect(pickPuzzle(20, [picked], first)).not.toBe(picked);
    // Nothing is rated near 3,000, so the hardest puzzles are used instead.
    const hardest = Math.max(...puzzles.map((puzzle) => puzzle.rating));
    expect(puzzleById[pickPuzzle(75, [], first)].rating).toBeGreaterThanOrEqual(hardest - 50);
    const two = puzzles.slice(0, 2);
    expect(() =>
      pickPuzzle(
        0,
        two.map((puzzle) => puzzle.id),
        first,
        two,
      ),
    ).toThrow();
  });

  it('plays the opponent reply inside a longer puzzle and scores the solve', () => {
    const puzzle = puzzles.find((candidate) => candidate.moves.length === 3)!;
    let run = runOn(puzzle.id);
    run = playSprintMove(run, puzzle.moves[0]);
    expect(run).toMatchObject({ ply: 2, phase: 'solve', solved: 0 });
    run = playSprintMove(run, puzzle.moves[2]);
    expect(run).toMatchObject({ phase: 'solved', solved: 1 });
    run = nextPuzzle(run, first);
    expect(run).toMatchObject({ ply: 0, phase: 'solve', solved: 1 });
    expect(run.puzzleIds).toHaveLength(2);
    expect(new Set(run.puzzleIds).size).toBe(2);
  });

  it('accepts any checkmate, not only the stored move', () => {
    const puzzle = puzzles.find(
      (candidate) =>
        candidate.moves.length === 1 &&
        matingMoves(candidate.fen).some((move) => move !== candidate.moves[0]),
    )!;
    const other = matingMoves(puzzle.fen).find((move) => move !== puzzle.moves[0])!;
    expect(playSprintMove(runOn(puzzle.id), other)).toMatchObject({ phase: 'solved', solved: 1 });
  });

  it('takes a life for a wrong move and ends the run at the third', () => {
    const puzzle = puzzles.find((candidate) => candidate.moves.length === 1)!;
    const wrong = (run: SprintRun) => playSprintMove({ ...run, puzzleIds: [puzzle.id] }, 'a1a1');
    let run = wrong(runOn(puzzle.id));
    expect(run).toMatchObject({ mistakes: 1, phase: 'missed', endReason: null });
    run = wrong(nextPuzzle(run, first));
    expect(run).toMatchObject({ mistakes: 2, phase: 'missed' });
    run = wrong(nextPuzzle(run, first));
    expect(run).toMatchObject({ mistakes: 3, phase: 'over', endReason: 'mistakes' });
    // Every miss is kept for the end card, the third included.
    expect(run.missedIds).toEqual([puzzle.id, puzzle.id, puzzle.id]);
    expect(() => playSprintMove(run, puzzle.moves[0])).toThrow();
    expect(() => nextPuzzle(run, first)).toThrow();
  });

  it('keeps misses in order, but not the puzzle left unfinished when time runs out', () => {
    const [missedFirst, solved, missedSecond, unfinished] = puzzles.filter(
      (candidate) => candidate.moves.length === 1,
    );
    let run = playSprintMove(runOn(missedFirst.id), 'a1a1');
    run = playSprintMove({ ...run, puzzleIds: [solved.id], phase: 'solve' }, solved.moves[0]);
    run = playSprintMove({ ...run, puzzleIds: [missedSecond.id], phase: 'solve' }, 'a1a1');
    run = timeUp({ ...run, puzzleIds: [unfinished.id], phase: 'solve' });
    expect(run.missedIds).toEqual([missedFirst.id, missedSecond.id]);
  });

  it('ends when time runs out and shows the clock', () => {
    const run = startSprint('3m', START, first);
    expect(run.missedIds).toEqual([]);
    expect(remainingMs(run, START)).toBe(180_000);
    expect(remainingMs(run, START + 185_000)).toBe(0);
    expect(timeUp(run)).toMatchObject({ phase: 'over', endReason: 'time' });
    const outOfLives = { ...run, phase: 'over' as const, endReason: 'mistakes' as const };
    expect(timeUp(outOfLives)).toBe(outOfLives);
    expect([180_000, 161_000, 160_001, 9_000, 1, 0].map(formatClock)).toEqual([
      '3:00',
      '2:41',
      '2:41',
      '0:09',
      '0:01',
      '0:00',
    ]);
  });

  it('sets the clock from the mode, and has none with no timer', () => {
    expect(
      SPRINT_MODES.map(({ mode }) => {
        const deadline = startSprint(mode, START, first).deadline;
        return deadline === null ? null : deadline - START;
      }),
    ).toEqual([60_000, 120_000, 180_000, 300_000, null]);
    const untimed = startSprint('untimed', START, first);
    expect(remainingMs(untimed, START + 10 * 60_000)).toBeNull();
    expect(sprintModeLabel('untimed')).toBe('No timer');
    expect(sprintModeLabel('1m')).toBe('1 min');
  });

  it('ends a run once every puzzle has been used', () => {
    const tiny = puzzles.filter((puzzle) => puzzle.moves.length === 1).slice(0, 2);
    let run = startSprint('untimed', START, first, tiny);
    run = playSprintMove(run, currentPuzzle(run).moves[0]);
    run = nextPuzzle(run, first, tiny);
    expect(run.puzzleIds).toHaveLength(2);
    run = playSprintMove(run, currentPuzzle(run).moves[0]);
    expect(nextPuzzle(run, first, tiny)).toMatchObject({
      phase: 'over',
      endReason: 'all-solved',
      solved: 2,
    });
  });
});
