import { courseSections } from '@/content/course';
import { LEVELS } from '@/content/levels';
import { skills } from '@/content/skills';
import { wonPositions } from '@/content/won-positions';

export const MILESTONE_IDS = [
  'puzzles-solved',
  'streak',
  'puzzle-rating',
  'learn-course',
  'computer-wins',
  'sprint',
  'finish-the-win',
  'daily-challenge',
  'square-trainer',
  'skills',
] as const;
export type MilestoneId = (typeof MILESTONE_IDS)[number];

export interface Milestone {
  id: MilestoneId;
  title: string;
  /** Each tier's goal on this milestone's measure, smallest first; tier 1 is the first goal. */
  goals: readonly number[];
  /** What reaching a goal takes, such as "Solve 10 puzzles without help". */
  goalText: (goal: number) => string;
  /** Shows "32 / 50" toward the next goal; not for a streak, rating, section or strength. */
  counted: boolean;
}

/** A tier earned for good: it stays even if the history it was measured from is trimmed. */
export interface EarnedMilestone {
  milestoneId: MilestoneId;
  tier: number;
  dateKey: string;
}

/** One number per milestone, measured from saved progress. */
export type MilestoneValues = Record<MilestoneId, number>;

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

export const MILESTONES: readonly Milestone[] = [
  {
    id: 'puzzles-solved',
    title: 'Puzzle solver',
    goals: [10, 50, 100, 250, 500, 1000],
    counted: true,
    goalText: (goal) => `Solve ${goal} puzzles without help`,
  },
  {
    id: 'streak',
    title: 'Streak',
    goals: [3, 7, 14, 30, 60, 100],
    // Earned on the best streak ever, so a count would mislead while the current one is shorter.
    counted: false,
    goalText: (goal) => `Practice ${goal} days in a row`,
  },
  {
    id: 'puzzle-rating',
    title: 'Puzzle rating',
    // The rating where each level above Beginner starts.
    goals: [700, 1000, 1300, 1600],
    counted: false,
    goalText: (goal) => `Reach a puzzle rating of ${goal}`,
  },
  {
    id: 'learn-course',
    title: 'Learn',
    goals: courseSections.map((_, index) => index + 1),
    counted: false,
    goalText: (goal) => `Finish Learn section ${goal}`,
  },
  {
    id: 'computer-wins',
    title: 'Beat the computer',
    goals: LEVELS.map((level) => level.value),
    counted: false,
    goalText: (goal) => `Beat the computer on ${LEVELS[goal - 1].name}`,
  },
  {
    id: 'sprint',
    title: 'Puzzle sprint',
    goals: [10, 20, 30],
    counted: true,
    goalText: (goal) => `Solve ${goal} in a timed sprint`,
  },
  {
    id: 'finish-the-win',
    title: 'Finish the win',
    goals: [1, 10, wonPositions.length],
    counted: true,
    goalText: (goal) =>
      goal === 1
        ? 'Checkmate from a won position'
        : goal === wonPositions.length
          ? `Checkmate from all ${goal} won positions`
          : `Checkmate from ${goal} won positions`,
  },
  {
    id: 'daily-challenge',
    title: 'Daily challenge',
    goals: [1, 7, 30],
    counted: true,
    goalText: (goal) =>
      goal === 1 ? 'Finish a daily challenge' : `Finish the daily challenge on ${goal} days`,
  },
  {
    id: 'square-trainer',
    title: 'Square trainer',
    goals: [10, 20, 30],
    counted: true,
    goalText: (goal) => `Find ${goal} squares in one round`,
  },
  {
    id: 'skills',
    title: 'Skills',
    goals: [1, 4, skills.length],
    counted: true,
    goalText: (goal) =>
      goal === skills.length
        ? `Master all ${goal} skills at one level`
        : `Master ${plural(goal, 'skill', 'skills')} at one level`,
  },
];

export const milestoneById = Object.fromEntries(
  MILESTONES.map((milestone) => [milestone.id, milestone]),
) as Record<MilestoneId, Milestone>;

export const TOTAL_TIERS = MILESTONES.reduce(
  (total, milestone) => total + milestone.goals.length,
  0,
);

/** The highest tier earned on a milestone, or 0 before the first. */
export function earnedTier(earned: readonly EarnedMilestone[], id: MilestoneId) {
  return earned.reduce(
    (highest, item) => (item.milestoneId === id ? Math.max(highest, item.tier) : highest),
    0,
  );
}

/** Tiers the values reach that are not saved yet, in milestone order and lowest tier first. */
export function newlyEarned(
  values: MilestoneValues,
  earned: readonly EarnedMilestone[],
  today: string,
): EarnedMilestone[] {
  const saved = new Set(earned.map((item) => `${item.milestoneId}:${item.tier}`));
  return MILESTONES.flatMap((milestone) =>
    milestone.goals.flatMap((goal, index) => {
      const tier = index + 1;
      if (values[milestone.id] < goal || saved.has(`${milestone.id}:${tier}`)) return [];
      return [{ milestoneId: milestone.id, tier, dateKey: today }];
    }),
  );
}

/** Where a milestone stands: tiers earned, and the next goal with the value so far toward it. */
export function milestoneProgress(
  milestone: Milestone,
  values: MilestoneValues,
  earned: readonly EarnedMilestone[],
) {
  const tier = earnedTier(earned, milestone.id);
  return {
    tier,
    tiers: milestone.goals.length,
    /** null once every tier is earned. */
    nextGoal: milestone.goals[tier] ?? null,
    value: values[milestone.id],
  };
}

/** Earned tiers from a save, without ones for milestones or tiers that no longer exist. */
export function knownEarned(earned: readonly EarnedMilestone[]) {
  return earned.filter(
    (item) =>
      item.milestoneId in milestoneById &&
      Number.isInteger(item.tier) &&
      item.tier >= 1 &&
      item.tier <= milestoneById[item.milestoneId].goals.length,
  );
}

/** Earned tiers as a route parameter, such as "puzzles-solved:3,streak:1". */
export function encodeEarned(earned: readonly Pick<EarnedMilestone, 'milestoneId' | 'tier'>[]) {
  return earned.map((item) => `${item.milestoneId}:${item.tier}`).join(',');
}

/** Reads a route parameter back, skipping anything that is not a known milestone tier. */
export function decodeEarned(text: string | undefined) {
  if (!text) return [];
  const read = text.split(',').map((part) => {
    const [milestoneId, tier] = part.split(':');
    return { milestoneId, tier: Number(tier), dateKey: '' } as EarnedMilestone;
  });
  return knownEarned(read).map(({ milestoneId, tier }) => ({ milestoneId, tier }));
}
