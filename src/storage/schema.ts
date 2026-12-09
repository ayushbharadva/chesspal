import { guideById, puzzleById } from '@/content';
import { readPosition } from '@/chess';
import { courseLessonById } from '@/content/course';
import { branchForGuide } from '@/content/lessons';
import { restartCourseRun } from '@/course/path';
import { lessonTarget, restartLesson } from '@/learning/lesson';
import { PUZZLE_LEVELS, SKILL_THEMES } from '@/content/types';
import { ROUTE_FORKS } from '@/daily-route/route';
import { knownEarned } from '@/milestones/milestones';
import { KEPT_GAMES } from '@/play/records';
import { KEPT_POSITION_WINS } from '@/play/position-wins';
import { bestScore, KEPT_SPRINTS } from '@/sprint/records';
import { DEFAULT_SPRINT_MODE, SPRINT_LIVES, SPRINT_MODES } from '@/sprint/sprint';
import {
  defaultSettings,
  emptyCourseProgress,
  emptyLessonProgress,
  PIECE_SETS,
  type SavedProgress,
} from '@/progress/types';
import { emptyVisionScores, KEPT_SCORES } from '@/vision/coordinates';
import { startingRating } from '@/workout/rating';
import { restartPuzzle } from '@/workout/session';

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
function integer(value: unknown, maximum = 100_000): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= maximum;
}
function validDate(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(Date.parse(value)) &&
    new Date(value).toISOString().slice(0, 10) === value
  );
}
function attempt(value: unknown) {
  return (
    record(value) &&
    typeof value.id === 'string' &&
    typeof value.puzzleId === 'string' &&
    typeof value.independent === 'boolean' &&
    validDate(value.dateKey) &&
    typeof value.completedAt === 'string' &&
    Number.isFinite(Date.parse(value.completedAt)) &&
    (value.ratingChange === undefined || Number.isInteger(value.ratingChange))
  );
}
function rating(value: unknown) {
  return record(value) && integer(value.value) && integer(value.best) && integer(value.rated);
}

function lessonIdentity(value: Record<string, unknown>) {
  return (
    typeof value.guideId === 'string' &&
    typeof value.targetId === 'string' &&
    (value.kind === 'branch' || value.kind === 'transfer') &&
    Boolean(lessonTarget(value.guideId, value.kind, value.targetId))
  );
}
function validLessonKey(key: string) {
  const [kind, guideId, targetId, extra] = key.split('/');
  return (
    !extra &&
    (kind === 'branch' || kind === 'transfer') &&
    Boolean(lessonTarget(guideId, kind, targetId))
  );
}
function lessonProgress(value: unknown) {
  if (
    !record(value) ||
    !Array.isArray(value.attempts) ||
    !record(value.sessions) ||
    !record(value.selected) ||
    !record(value.viewed)
  )
    return false;
  if (
    !value.attempts.every(
      (item: unknown) =>
        record(item) &&
        lessonIdentity(item) &&
        typeof item.id === 'string' &&
        typeof item.independent === 'boolean' &&
        validDate(item.dateKey) &&
        typeof item.completedAt === 'string' &&
        Number.isFinite(Date.parse(item.completedAt)),
    )
  )
    return false;
  for (const [key, session] of Object.entries(value.sessions)) {
    if (
      !validLessonKey(key) ||
      !record(session) ||
      !lessonIdentity(session) ||
      key.split('/')[1] !== session.guideId ||
      key.split('/')[0] !== session.kind ||
      key.split('/')[2] !== session.targetId ||
      typeof session.id !== 'string' ||
      !integer(session.ply) ||
      !integer(session.mistakes) ||
      !['solve', 'complete'].includes(String(session.phase)) ||
      !['guided', 'recall'].includes(String(session.scaffold)) ||
      typeof session.usedHelp !== 'boolean' ||
      typeof session.hintShown !== 'boolean' ||
      typeof session.lastWrong !== 'boolean' ||
      (session.scaffold === 'guided' && !session.usedHelp) ||
      !(
        session.acceptedMove === null ||
        (typeof session.acceptedMove === 'string' &&
          /^[a-h][1-8][a-h][1-8][qrbn]?$/.test(session.acceptedMove))
      )
    )
      return false;
    if (session.kind === 'branch') {
      const branch = branchForGuide(String(session.guideId), String(session.targetId))!;
      const side = guideById[String(session.guideId)].side === 'b' ? 1 : 0;
      if (
        session.phase === 'complete'
          ? session.ply !== branch.moves.length
          : session.ply >= branch.moves.length || Number(session.ply) % 2 !== side
      )
        return false;
    } else {
      if (session.scaffold !== 'recall') return false;
      if (session.phase === 'complete') {
        const target = lessonTarget(String(session.guideId), 'transfer', String(session.targetId));
        if (
          !target ||
          !('answers' in target) ||
          session.ply !== 1 ||
          !target.answers.includes(String(session.acceptedMove))
        )
          return false;
      } else if (session.ply !== 0 || session.acceptedMove !== null) return false;
    }
  }
  for (const [guideId, key] of Object.entries(value.selected)) {
    if (typeof key !== 'string' || !validLessonKey(key) || key.split('/')[1] !== guideId)
      return false;
  }
  for (const [key, ply] of Object.entries(value.viewed)) {
    const [kind, guideId, targetId] = key.split('/');
    if (
      kind !== 'branch' ||
      !validLessonKey(key) ||
      !integer(ply, branchForGuide(guideId, targetId)!.moves.length)
    )
      return false;
  }
  return true;
}

const MODES = ['daily', 'extra', 'review', 'skill', 'route'];
function rung(value: unknown) {
  return value === 1 || value === 2 || value === 3;
}
function puzzleLevel(value: unknown) {
  return PUZZLE_LEVELS.some((level) => level === value);
}
function skillTheme(value: unknown) {
  return SKILL_THEMES.some((theme) => theme === value);
}
function themeProgress(value: unknown) {
  return (
    record(value) &&
    Object.entries(value).every(
      ([theme, progress]) =>
        skillTheme(theme) &&
        record(progress) &&
        integer(progress.runs) &&
        Array.isArray(progress.cleared) &&
        progress.cleared.every(rung) &&
        new Set(progress.cleared).size === progress.cleared.length,
    )
  );
}
/** Skill progress by level, or the older shape by theme alone. */
function skillProgress(value: unknown) {
  return (
    themeProgress(value) ||
    (record(value) &&
      Object.entries(value).every(
        ([level, themes]) => puzzleLevel(Number(level)) && themeProgress(themes),
      ))
  );
}
/** Older saves kept one set of skill progress; it belongs to the level the player had chosen. */
function skillProgressByLevel(value: unknown, level: unknown) {
  if (!record(value)) return {};
  return Object.keys(value).some(skillTheme)
    ? { [puzzleLevel(level) ? Number(level) : 1]: value }
    : value;
}
function visionScores(value: unknown) {
  return (
    record(value) &&
    [value.w, value.b].every(
      (scores) =>
        Array.isArray(scores) &&
        scores.length <= KEPT_SCORES &&
        scores.every((score) => integer(score, 1000)),
    )
  );
}

function routeRuns(value: unknown) {
  return (
    Array.isArray(value) &&
    value.every(
      (run: unknown) =>
        record(run) &&
        validDate(run.dateKey) &&
        integer(run.score, 100) &&
        integer(run.steepTaken, ROUTE_FORKS.length) &&
        puzzleLevel(run.level),
    )
  );
}
const GAME_OUTCOMES = ['win', 'loss', 'draw'];
const GAME_ENDS = ['checkmate', 'stalemate', 'material', 'fifty', 'repetition', 'resigned'];
function gameResults(value: unknown) {
  return (
    Array.isArray(value) &&
    value.length <= KEPT_GAMES &&
    value.every(
      (game: unknown) =>
        record(game) &&
        typeof game.id === 'string' &&
        puzzleLevel(game.strength) &&
        (game.playerColor === 'w' || game.playerColor === 'b') &&
        GAME_OUTCOMES.includes(String(game.outcome)) &&
        GAME_ENDS.includes(String(game.reason)) &&
        integer(game.playerMoves, 10_000) &&
        integer(game.undos, 10_000) &&
        validDate(game.dateKey) &&
        typeof game.finishedAt === 'string' &&
        Number.isFinite(Date.parse(game.finishedAt)),
    )
  );
}
const SPRINT_ENDS = ['time', 'mistakes', 'all-solved'];
function sprintMode(value: unknown) {
  return SPRINT_MODES.some((option) => option.mode === value);
}
function sprintBests(value: unknown) {
  return (
    record(value) &&
    Object.entries(value).every(([mode, best]) => sprintMode(mode) && integer(best, 100_000))
  );
}
function sprintRuns(value: unknown) {
  return (
    Array.isArray(value) &&
    value.length <= KEPT_SPRINTS &&
    value.every(
      (run: unknown) =>
        record(run) &&
        typeof run.id === 'string' &&
        // Runs saved before there were modes have none.
        (run.mode === undefined || sprintMode(run.mode)) &&
        integer(run.score, 10_000) &&
        integer(run.mistakes, SPRINT_LIVES) &&
        SPRINT_ENDS.includes(String(run.endReason)) &&
        validDate(run.dateKey) &&
        typeof run.finishedAt === 'string' &&
        Number.isFinite(Date.parse(run.finishedAt)),
    )
  );
}
function positionWins(value: unknown) {
  return (
    Array.isArray(value) &&
    value.length <= KEPT_POSITION_WINS &&
    value.every(
      (win: unknown) =>
        record(win) &&
        typeof win.id === 'string' &&
        typeof win.positionId === 'string' &&
        validDate(win.dateKey) &&
        typeof win.finishedAt === 'string' &&
        Number.isFinite(Date.parse(win.finishedAt)),
    )
  );
}
// Checked loosely, so a save never fails over a milestone since removed; decoding drops those.
function earnedMilestones(value: unknown) {
  return (
    Array.isArray(value) &&
    value.length <= 1_000 &&
    value.every(
      (item: unknown) =>
        record(item) &&
        typeof item.milestoneId === 'string' &&
        integer(item.tier, 100) &&
        validDate(item.dateKey),
    )
  );
}
function courseProgress(value: unknown) {
  if (!record(value) || !Array.isArray(value.results)) return false;
  // Results for lessons removed from the course are kept but ignored by the path.
  const results = value.results.every(
    (item: unknown) =>
      record(item) &&
      typeof item.id === 'string' &&
      typeof item.lessonId === 'string' &&
      (item.stars === 1 || item.stars === 2 || item.stars === 3) &&
      validDate(item.dateKey) &&
      typeof item.completedAt === 'string' &&
      Number.isFinite(Date.parse(item.completedAt)),
  );
  const current = value.current;
  return (
    results &&
    (current === null ||
      (record(current) &&
        typeof current.lessonId === 'string' &&
        integer(current.slips) &&
        integer(current.step)))
  );
}
function settings(value: unknown) {
  return (
    record(value) &&
    ['system', 'light', 'dark'].includes(String(value.appearance)) &&
    typeof value.haptics === 'boolean' &&
    (value.sounds === undefined || typeof value.sounds === 'boolean') &&
    (value.pieceSet === undefined || PIECE_SETS.some((set) => set === value.pieceSet)) &&
    (value.reminder === undefined || reminder(value.reminder)) &&
    (value.coach === undefined || typeof value.coach === 'boolean')
  );
}
function reminder(value: unknown) {
  return (
    record(value) &&
    typeof value.enabled === 'boolean' &&
    integer(value.hour, 23) &&
    integer(value.minute, 59)
  );
}
function routeState(value: unknown) {
  return (
    record(value) &&
    skillTheme(value.theme) &&
    Array.isArray(value.steepIds) &&
    value.steepIds.length === ROUTE_FORKS.length &&
    value.steepIds.every((id: unknown) => typeof id === 'string' && puzzleById[id]) &&
    Array.isArray(value.taken) &&
    value.taken.every((index: unknown) => ROUTE_FORKS.some((fork) => fork === index)) &&
    typeof value.choosing === 'boolean'
  );
}

export function validProgress(value: unknown): value is SavedProgress {
  if (
    !record(value) ||
    !Array.isArray(value.attempts) ||
    !value.attempts.every(attempt) ||
    !Array.isArray(value.completions) ||
    !record(value.guideProgress)
  )
    return false;
  if (value.lessonProgress !== undefined && !lessonProgress(value.lessonProgress)) return false;
  if (value.level !== undefined && value.level !== null && !puzzleLevel(value.level)) return false;
  if (value.rating !== undefined && value.rating !== null && !rating(value.rating)) return false;
  if (value.skillProgress !== undefined && !skillProgress(value.skillProgress)) return false;
  if (value.visionScores !== undefined && !visionScores(value.visionScores)) return false;
  if (value.routeRuns !== undefined && !routeRuns(value.routeRuns)) return false;
  if (value.courseProgress !== undefined && !courseProgress(value.courseProgress)) return false;
  if (value.gameResults !== undefined && !gameResults(value.gameResults)) return false;
  if (value.sprintRuns !== undefined && !sprintRuns(value.sprintRuns)) return false;
  if (value.positionWins !== undefined && !positionWins(value.positionWins)) return false;
  if (value.earnedMilestones !== undefined && !earnedMilestones(value.earnedMilestones))
    return false;
  const legacy = value as { sprintBest?: unknown };
  if (legacy.sprintBest !== undefined && legacy.sprintBest !== null && !integer(legacy.sprintBest))
    return false;
  if (value.sprintBests !== undefined && !sprintBests(value.sprintBests)) return false;
  if (value.sprintMode !== undefined && !sprintMode(value.sprintMode)) return false;
  if (value.settings !== undefined && !settings(value.settings)) return false;
  if (
    value.streakShownOn !== undefined &&
    value.streakShownOn !== null &&
    !validDate(value.streakShownOn)
  )
    return false;
  if (
    !value.completions.every(
      (item: unknown) =>
        record(item) &&
        typeof item.id === 'string' &&
        validDate(item.dateKey) &&
        integer(item.total, 100) &&
        integer(item.independent, Number(item.total)) &&
        MODES.includes(String(item.mode)),
    )
  )
    return false;
  for (const [id, progress] of Object.entries(value.guideProgress)) {
    if (!guideById[id]) continue;
    if (
      !record(progress) ||
      !integer(progress.viewedPly, guideById[id].moves.length) ||
      !integer(progress.practicePly, guideById[id].moves.length) ||
      (progress.practicePly !== guideById[id].moves.length &&
        Number(progress.practicePly) % 2 !== (guideById[id].side === 'b' ? 1 : 0)) ||
      !(
        progress.completedAt === null ||
        (typeof progress.completedAt === 'string' &&
          Number.isFinite(Date.parse(progress.completedAt)))
      )
    )
      return false;
  }
  const session = value.currentSession;
  if (session === null) return true;
  if (
    !record(session) ||
    typeof session.id !== 'string' ||
    !validDate(session.dateKey) ||
    !Array.isArray(session.puzzleIds) ||
    !session.puzzleIds.length ||
    !session.puzzleIds.every((id: unknown) => typeof id === 'string' && puzzleById[id]) ||
    new Set(session.puzzleIds).size !== session.puzzleIds.length
  )
    return false;
  if (
    !integer(session.index, session.puzzleIds.length) ||
    !integer(session.ply) ||
    !integer(session.hintsShown, 3) ||
    typeof session.usedHelp !== 'boolean' ||
    !integer(session.mistakes) ||
    typeof session.lastWrong !== 'boolean' ||
    !(session.acceptedFen === null || typeof session.acceptedFen === 'string')
  )
    return false;
  if (typeof session.acceptedFen === 'string') {
    try {
      readPosition(session.acceptedFen);
    } catch {
      return false;
    }
  }
  if (!(
    session.acceptedMove === null ||
    (typeof session.acceptedMove === 'string' &&
      /^[a-h][1-8][a-h][1-8][qrbn]?$/.test(session.acceptedMove))
  ))
    return false;
  // Saves from before wrong-move replies have no `wrongMove`; a shown one belongs to a puzzle in play.
  if (
    session.wrongMove !== undefined &&
    session.wrongMove !== null &&
    !(
      typeof session.wrongMove === 'string' &&
      /^[a-h][1-8][a-h][1-8][qrbn]?$/.test(session.wrongMove) &&
      session.phase === 'solve'
    )
  )
    return false;
  if (
    session.mode === 'skill'
      ? !record(session.skill) ||
        !skillTheme(session.skill.theme) ||
        !rung(session.skill.rung) ||
        !integer(session.skill.run) ||
        (session.skill.level !== undefined && !puzzleLevel(session.skill.level))
      : session.skill !== undefined
  )
    return false;
  if (session.mode === 'route' ? !routeState(session.route) : session.route !== undefined)
    return false;
  if (
    !MODES.includes(String(session.mode)) ||
    !['solve', 'replay', 'feedback', 'complete'].includes(String(session.phase)) ||
    !Array.isArray(session.results) ||
    !session.results.every(attempt)
  )
    return false;
  if (session.phase === 'complete')
    return (
      session.index === session.puzzleIds.length &&
      session.results.length === session.puzzleIds.length
    );
  if (session.index >= session.puzzleIds.length) return false;
  const puzzle = puzzleById[String(session.puzzleIds[session.index])];
  if (
    session.ply > puzzle.moves.length ||
    (session.phase === 'solve' && (session.ply % 2 !== 0 || session.ply >= puzzle.moves.length))
  )
    return false;
  return session.results.length === session.index + (session.phase === 'feedback' ? 1 : 0);
}

/** A run in a lesson that has since been removed or shortened is dropped; others start over. */
function courseProgressFor(value: SavedProgress['courseProgress'] | undefined) {
  if (!value) return emptyCourseProgress();
  const entry = value.current && courseLessonById[value.current.lessonId];
  const fits = entry && value.current!.step <= entry.lesson.steps.length;
  return { ...value, current: fits ? restartCourseRun(value.current) : null };
}

/** Opening lessons left part-way start again from their first move. */
function lessonProgressFor(value: SavedProgress['lessonProgress'] | undefined) {
  if (!value) return emptyLessonProgress();
  const sessions = Object.fromEntries(
    Object.entries(value.sessions).map(([key, session]) => [key, restartLesson(session)]),
  );
  return { ...value, sessions };
}

export function decodeProgress(raw: string) {
  const envelope: unknown = JSON.parse(raw);
  if (!record(envelope) || envelope.version !== 1 || !validProgress(envelope.state))
    throw new Error('Invalid saved progress');
  // Saves from before sprint modes kept one best, which was always for 3 minutes.
  const { sprintBest: legacyBest, ...state } = envelope.state as SavedProgress & {
    sprintBest?: number | null;
  };
  const runs = (state.sprintRuns ?? []).map((run) => ({
    ...run,
    mode: run.mode ?? DEFAULT_SPRINT_MODE,
  }));
  const legacyThreeMinute = legacyBest ?? bestScore(runs, DEFAULT_SPRINT_MODE);
  const skill = state.currentSession?.skill;
  // Skill rounds saved before levels were recorded were played at the saved level.
  const saved = state.currentSession && {
    ...state.currentSession,
    wrongMove: state.currentSession.wrongMove ?? null,
  };
  const session =
    saved && skill && skill.level === undefined
      ? { ...saved, skill: { ...skill, level: state.level ?? 1 } }
      : saved;
  return {
    ...envelope,
    state: {
      ...state,
      // Reopening the app starts an unfinished puzzle or lesson from the beginning.
      currentSession: session && restartPuzzle(session),
      lessonProgress: lessonProgressFor(state.lessonProgress),
      level: state.level ?? null,
      // Saves from before ratings start at the middle of their level.
      rating: state.rating ?? (state.level ? startingRating(state.level) : null),
      skillProgress: skillProgressByLevel(state.skillProgress, state.level),
      visionScores: state.visionScores ?? emptyVisionScores(),
      routeRuns: state.routeRuns ?? [],
      courseProgress: courseProgressFor(state.courseProgress),
      gameResults: state.gameResults ?? [],
      sprintRuns: runs,
      sprintBests:
        state.sprintBests ??
        (legacyThreeMinute === null ? {} : { [DEFAULT_SPRINT_MODE]: legacyThreeMinute }),
      sprintMode: state.sprintMode ?? DEFAULT_SPRINT_MODE,
      positionWins: state.positionWins ?? [],
      // Saves from before milestones earn theirs quietly at the next launch.
      earnedMilestones: knownEarned(state.earnedMilestones ?? []),
      settings: { ...defaultSettings(), ...state.settings },
      streakShownOn: state.streakShownOn ?? null,
    },
  };
}
