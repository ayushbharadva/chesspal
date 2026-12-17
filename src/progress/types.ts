import { type CourseResult } from '@/course/path';
import { type RouteRun } from '@/daily-route/route';
import { type GameRecord } from '@/play/records';
import { type EarnedMilestone } from '@/milestones/milestones';
import { type PositionWin } from '@/play/position-wins';
import { type SprintRecord } from '@/sprint/records';
import { DEFAULT_SPRINT_MODE, type SprintMode } from '@/sprint/sprint';
import { type PuzzleLevel, type SkillTheme } from '@/content/types';
import { type Rung, type SkillProgressByLevel } from '@/skills/ladder';
import { emptyVisionScores, type VisionScores } from '@/vision/coordinates';
import { type PuzzleRating } from '@/workout/rating';

export interface Attempt {
  id: string;
  puzzleId: string;
  independent: boolean;
  dateKey: string;
  completedAt: string;
  /** How much this attempt moved the puzzle rating; only first tries are rated. */
  ratingChange?: number;
}

export type PracticeMode = 'daily' | 'extra' | 'review' | 'skill' | 'route';

export interface Session {
  id: string;
  mode: PracticeMode;
  dateKey: string;
  puzzleIds: string[];
  index: number;
  ply: number;
  phase: 'solve' | 'replay' | 'feedback' | 'complete';
  hintsShown: number;
  usedHelp: boolean;
  mistakes: number;
  /** A wrong move with no stored reply: say try again. */
  lastWrong: boolean;
  /** A wrong move on the board with the opponent's stored reply, until Back one move or Reset. */
  wrongMove: string | null;
  acceptedFen: string | null;
  acceptedMove: string | null;
  results: Attempt[];
  /** Present on skill ladder runs: the theme, rung, run number and level that seeded the puzzles. */
  skill?: { theme: SkillTheme; rung: Rung; run: number; level: PuzzleLevel };
  /** Present on daily routes: the harder puzzles on offer and the forks already taken. */
  route?: { theme: SkillTheme; steepIds: string[]; taken: number[]; choosing: boolean };
}

export interface GuideProgress {
  viewedPly: number;
  practicePly: number;
  completedAt: string | null;
}

export interface Completion {
  id: string;
  dateKey: string;
  independent: number;
  total: number;
  mode: PracticeMode;
}

export type LessonKind = 'branch' | 'transfer';
export interface LessonAttempt {
  id: string;
  guideId: string;
  targetId: string;
  kind: LessonKind;
  independent: boolean;
  dateKey: string;
  completedAt: string;
}
export interface LessonSession {
  id: string;
  guideId: string;
  targetId: string;
  kind: LessonKind;
  ply: number;
  phase: 'solve' | 'complete';
  scaffold: 'guided' | 'recall';
  usedHelp: boolean;
  hintShown: boolean;
  mistakes: number;
  lastWrong: boolean;
  acceptedMove: string | null;
}
export interface LessonProgress {
  attempts: LessonAttempt[];
  sessions: Record<string, LessonSession>;
  selected: Record<string, string>;
  viewed: Record<string, number>;
}
export function emptyLessonProgress(): LessonProgress {
  return { attempts: [], sessions: {}, selected: {}, viewed: {} };
}

/** The Learn lesson being played: the step reached and slips so far. */
export interface CourseRun {
  lessonId: string;
  /** Equal to the lesson's step count once every step is done. */
  step: number;
  slips: number;
}
export interface CourseProgress {
  results: CourseResult[];
  current: CourseRun | null;
}
export function emptyCourseProgress(): CourseProgress {
  return { results: [], current: null };
}

export type Appearance = 'system' | 'light' | 'dark';
/** Piece designs the player can choose in Settings; the artwork is in src/components/board. */
export const PIECE_SETS = ['classic', 'modern', 'wood'] as const;
export type PieceSetId = (typeof PIECE_SETS)[number];
/** A once-a-day nudge at the player's local time, sent only on days without practice. */
export interface ReminderSetting {
  enabled: boolean;
  hour: number;
  minute: number;
}
export interface Settings {
  appearance: Appearance;
  haptics: boolean;
  sounds: boolean;
  pieceSet: PieceSetId;
  reminder: ReminderSetting;
  /** Warns about a big mistake in a game before the computer replies. */
  coach: boolean;
}
export function defaultSettings(): Settings {
  return {
    appearance: 'system',
    haptics: true,
    sounds: true,
    pieceSet: 'classic',
    reminder: { enabled: false, hour: 19, minute: 0 },
    coach: true,
  };
}

export interface SavedProgress {
  attempts: Attempt[];
  completions: Completion[];
  currentSession: Session | null;
  guideProgress: Record<string, GuideProgress>;
  lessonProgress: LessonProgress;
  /** Chosen once by the player, then follows the rating; null until then. */
  level: PuzzleLevel | null;
  /** Starts from the chosen level; null until a level is chosen. */
  rating: PuzzleRating | null;
  skillProgress: SkillProgressByLevel;
  visionScores: VisionScores;
  routeRuns: RouteRun[];
  courseProgress: CourseProgress;
  /** Finished games against the computer; a game in progress is never saved. */
  gameResults: GameRecord[];
  /** Finished puzzle sprints; a sprint in progress is never saved. */
  sprintRuns: SprintRecord[];
  /** The highest sprint score ever in each mode, kept even after its run is dropped. */
  sprintBests: Partial<Record<SprintMode, number>>;
  /** The sprint length last picked, so the Start card opens on it. */
  sprintMode: SprintMode;
  /** Won positions finished with checkmate; tries that fell short are not saved. */
  positionWins: PositionWin[];
  /** Milestone tiers earned, each kept for good once reached. */
  earnedMilestones: EarnedMilestone[];
  settings: Settings;
  /** The last day the streak screen was shown, so it opens once a day. */
  streakShownOn: string | null;
}

export function emptyProgress(): SavedProgress {
  return {
    attempts: [],
    completions: [],
    currentSession: null,
    guideProgress: {},
    lessonProgress: emptyLessonProgress(),
    level: null,
    rating: null,
    skillProgress: {},
    visionScores: emptyVisionScores(),
    routeRuns: [],
    courseProgress: emptyCourseProgress(),
    gameResults: [],
    sprintRuns: [],
    sprintBests: {},
    sprintMode: DEFAULT_SPRINT_MODE,
    positionWins: [],
    earnedMilestones: [],
    settings: defaultSettings(),
    streakShownOn: null,
  };
}
