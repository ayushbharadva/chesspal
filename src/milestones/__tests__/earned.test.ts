import { type EarnedMilestone } from '@/milestones/milestones';
import { useProgressStore } from '@/progress/store';
import { type Attempt, emptyProgress } from '@/progress/types';
import { decodeProgress, validProgress } from '@/storage/schema';

const state = useProgressStore.getState;
const today = '2026-12-09';

function solved(count: number): Attempt[] {
  return Array.from({ length: count }, (_, index) => ({
    id: `attempt-${index}`,
    puzzleId: `puzzle-${index}`,
    independent: true,
    dateKey: '2026-12-01',
    completedAt: '2026-12-01T10:00:00Z',
  }));
}

beforeEach(() => useProgressStore.setState({ ...emptyProgress(), hydrated: true }));

describe('earned milestones', () => {
  it('saves what is newly reached once and returns it', () => {
    expect(state().awardMilestones(today)).toEqual([]);
    useProgressStore.setState({ attempts: solved(10) });
    const first = state().awardMilestones(today);
    expect(first).toEqual([{ milestoneId: 'puzzles-solved', tier: 1, dateKey: today }]);
    expect(state().awardMilestones('2026-12-10')).toEqual([]);
    expect(state().earnedMilestones).toEqual(first);
  });

  it('keeps an earned tier after the history behind it is trimmed', () => {
    useProgressStore.setState({ visionScores: { w: [24], b: [] } });
    state().awardMilestones(today);
    useProgressStore.setState({ visionScores: { w: [3], b: [] } });
    expect(state().awardMilestones(today)).toEqual([]);
    expect(state().earnedMilestones.map((item) => item.tier)).toEqual([1, 2]);
  });

  it('loads saves from before milestones with none, ready to earn them at launch', () => {
    const { earnedMilestones: _earned, ...older } = { ...emptyProgress(), attempts: solved(12) };
    const loaded = decodeProgress(JSON.stringify({ state: older, version: 1 })).state;
    expect(loaded.earnedMilestones).toEqual([]);
  });

  it('drops saved tiers that no longer exist and rejects malformed ones', () => {
    const kept: EarnedMilestone = { milestoneId: 'streak', tier: 2, dateKey: today };
    const retired = { milestoneId: 'retired', tier: 1, dateKey: today };
    const saved = { ...emptyProgress(), earnedMilestones: [kept, retired] };
    expect(
      decodeProgress(JSON.stringify({ state: saved, version: 1 })).state.earnedMilestones,
    ).toEqual([kept]);
    const broken: Partial<Record<keyof EarnedMilestone, unknown>>[] = [
      { milestoneId: 3 },
      { tier: -1 },
      { tier: 1.5 },
      { dateKey: 'today' },
    ];
    for (const change of broken)
      expect(
        validProgress({ ...emptyProgress(), earnedMilestones: [{ ...kept, ...change }] }),
      ).toBe(false);
    expect(validProgress({ ...emptyProgress(), earnedMilestones: {} })).toBe(false);
  });
});
