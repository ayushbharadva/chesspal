import { skills } from '@/content/skills';
import { wonPositions } from '@/content/won-positions';
import {
  decodeEarned,
  earnedTier,
  encodeEarned,
  knownEarned,
  MILESTONE_IDS,
  milestoneById,
  milestoneProgress,
  MILESTONES,
  newlyEarned,
  TOTAL_TIERS,
  type EarnedMilestone,
  type MilestoneValues,
} from '@/milestones/milestones';

const today = '2026-12-09';

function values(changes: Partial<MilestoneValues> = {}): MilestoneValues {
  return {
    ...(Object.fromEntries(MILESTONE_IDS.map((id) => [id, 0])) as MilestoneValues),
    ...changes,
  };
}

describe('milestones', () => {
  it('has one definition per id, with goals rising from tier 1', () => {
    expect(MILESTONES.map((milestone) => milestone.id)).toEqual([...MILESTONE_IDS]);
    for (const milestone of MILESTONES) {
      expect(milestone.goals.length).toBeGreaterThan(0);
      milestone.goals.forEach((goal, index) =>
        expect(goal).toBeGreaterThan(milestone.goals[index - 1] ?? 0),
      );
    }
    expect(TOTAL_TIERS).toBe(40);
  });

  it('words each goal plainly', () => {
    expect(milestoneById['puzzles-solved'].goalText(10)).toBe('Solve 10 puzzles without help');
    expect(milestoneById.streak.goalText(7)).toBe('Practice 7 days in a row');
    expect(milestoneById['computer-wins'].goalText(1)).toBe('Beat the computer on Beginner');
    expect(milestoneById['computer-wins'].goalText(5)).toBe('Beat the computer on Expert');
    expect(milestoneById['finish-the-win'].goalText(1)).toBe('Checkmate from a won position');
    expect(milestoneById['finish-the-win'].goalText(wonPositions.length)).toBe(
      `Checkmate from all ${wonPositions.length} won positions`,
    );
    expect(milestoneById['daily-challenge'].goalText(1)).toBe('Finish a daily challenge');
    expect(milestoneById.skills.goalText(1)).toBe('Master 1 skill at one level');
    expect(milestoneById.skills.goalText(skills.length)).toBe(
      `Master all ${skills.length} skills at one level`,
    );
  });

  it('earns every tier crossed, several at once, and nothing below the first goal', () => {
    expect(newlyEarned(values({ 'puzzles-solved': 9 }), [], today)).toEqual([]);
    expect(newlyEarned(values({ 'puzzles-solved': 120, streak: 3 }), [], today)).toEqual([
      { milestoneId: 'puzzles-solved', tier: 1, dateKey: today },
      { milestoneId: 'puzzles-solved', tier: 2, dateKey: today },
      { milestoneId: 'puzzles-solved', tier: 3, dateKey: today },
      { milestoneId: 'streak', tier: 1, dateKey: today },
    ]);
  });

  it('never earns a saved tier again, even when the value falls back', () => {
    const earned: EarnedMilestone[] = [
      { milestoneId: 'puzzles-solved', tier: 1, dateKey: '2026-12-01' },
      { milestoneId: 'puzzle-rating', tier: 2, dateKey: '2026-12-01' },
    ];
    expect(newlyEarned(values({ 'puzzles-solved': 50 }), earned, today)).toEqual([
      { milestoneId: 'puzzles-solved', tier: 2, dateKey: today },
    ]);
    expect(newlyEarned(values({ 'puzzle-rating': 650 }), earned, today)).toEqual([]);
    expect(earnedTier(earned, 'puzzle-rating')).toBe(2);
    expect(earnedTier(earned, 'streak')).toBe(0);
  });

  it('shows the next goal, then none once every tier is earned', () => {
    const sprint = milestoneById.sprint;
    const earned: EarnedMilestone[] = [{ milestoneId: 'sprint', tier: 1, dateKey: today }];
    expect(milestoneProgress(sprint, values({ sprint: 14 }), earned)).toEqual({
      tier: 1,
      tiers: 3,
      nextGoal: 20,
      value: 14,
    });
    const all = sprint.goals.map((_, index) => ({
      milestoneId: 'sprint' as const,
      tier: index + 1,
      dateKey: today,
    }));
    expect(milestoneProgress(sprint, values({ sprint: 31 }), all)).toMatchObject({
      tier: 3,
      nextGoal: null,
    });
  });

  it('drops saved tiers for milestones or tiers that no longer exist', () => {
    const kept: EarnedMilestone = { milestoneId: 'streak', tier: 6, dateKey: today };
    const gone = [
      { milestoneId: 'retired', tier: 1, dateKey: today },
      { milestoneId: 'streak', tier: 7, dateKey: today },
      { milestoneId: 'streak', tier: 0, dateKey: today },
    ] as unknown as EarnedMilestone[];
    expect(knownEarned([kept, ...gone])).toEqual([kept]);
  });

  it('passes earned tiers through a route and skips anything unknown', () => {
    const earned = [
      { milestoneId: 'puzzles-solved' as const, tier: 3 },
      { milestoneId: 'streak' as const, tier: 1 },
    ];
    const text = encodeEarned(earned);
    expect(text).toBe('puzzles-solved:3,streak:1');
    expect(decodeEarned(text)).toEqual(earned);
    expect(decodeEarned(`${text},retired:1,streak:9,streak:x`)).toEqual(earned);
    expect(decodeEarned(undefined)).toEqual([]);
  });
});
