import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { positionAfter, type ChessColor } from '@/chess';
import { guideById, puzzleById } from '@/content';
import { courseLessonById } from '@/content/course';
import { bestStars, lessonStatus, restartCourseRun, starsForSlips } from '@/course/path';
import { recordRun, routeScore } from '@/daily-route/route';
import { type PuzzleLevel, type SkillTheme } from '@/content/types';
import { branchForGuide } from '@/content/lessons';
import { milestoneValues } from '@/milestones/measure';
import { type EarnedMilestone, newlyEarned } from '@/milestones/milestones';
import { type PlayGame } from '@/play/game';
import { addRecord, recordFor } from '@/play/records';
import { addPositionWin, positionWinFor } from '@/play/position-wins';
import { addSprintRecord, sprintRecordFor } from '@/sprint/records';
import { type SprintMode, type SprintRun } from '@/sprint/sprint';
import {
  answerLesson,
  beginLesson,
  lessonAttempt,
  lessonKey,
  lessonTarget,
  restartLesson,
  wrongLessonMove,
} from '@/learning/lesson';
import {
  emptyProgress,
  type Attempt,
  type GuideProgress,
  type PracticeMode,
  type SavedProgress,
  type Settings,
  type LessonKind,
} from '@/progress/types';
import { RUNG_SIZE, rungCleared, type Rung } from '@/skills/ladder';
import { progressStorage, PROGRESS_KEY, reportStorageIssues } from '@/storage/storage';
import { dateKey } from '@/utils/date-key';
import { recordScore } from '@/vision/coordinates';
import { applyRating, isFirstTry, levelForRating, startingRating } from '@/workout/rating';
import {
  applyAnswer,
  attemptFor,
  chooseFork,
  makeRouteSession,
  makeSession,
  nextPuzzle,
  relevelSession,
  restartPuzzle,
  undoWrongMove,
} from '@/workout/session';

/** Adds a finished puzzle to the log. A first try also moves the rating, and the level follows it. */
function recordAttempt(state: SavedProgress, result: Attempt) {
  const { rating, level } = state;
  if (!rating || !isFirstTry(state.attempts, result.puzzleId))
    return { attempt: result, attempts: [...state.attempts, result], rating, level };
  const next = applyRating(rating, puzzleById[result.puzzleId].rating, result.independent);
  const attempt = { ...result, ratingChange: next.value - rating.value };
  return {
    attempt,
    attempts: [...state.attempts, attempt],
    rating: next,
    level: levelForRating(next.value),
  };
}

interface ProgressStore extends SavedProgress {
  hydrated: boolean;
  storageIssue: boolean;
  startPractice: (mode?: PracticeMode) => boolean;
  /** Saves the level, starts the rating there and moves a practice round's unstarted puzzles to it. */
  setLevel: (level: PuzzleLevel) => void;
  /** Starts a ladder run; false while another practice round is unfinished. */
  startSkill: (theme: SkillTheme, rung: Rung) => boolean;
  /** Starts today's route; false while another round is unfinished or today's run is done. */
  startRoute: () => boolean;
  chooseRoute: (steep: boolean) => void;
  updateSettings: (patch: Partial<Settings>) => void;
  recordVision: (side: ChessColor, score: number) => void;
  /** Saves a finished game once; a game still going is ignored. */
  recordGame: (game: PlayGame) => void;
  recordSprint: (run: SprintRun) => void;
  setSprintMode: (mode: SprintMode) => void;
  answer: (move: string) => void;
  hint: () => void;
  reveal: () => void;
  replayStep: (delta: number) => void;
  /** After a wrong move: take it back and try again from the same position. */
  undoWrongMove: () => void;
  /** After a wrong move: start the puzzle again from its first move. */
  resetPuzzle: () => void;
  continuePractice: () => boolean;
  /** Leaving a round part-way: the unfinished puzzle starts again from its first move. */
  leavePractice: () => void;
  saveGuide: (id: string, progress: Partial<GuideProgress>) => void;
  selectLesson: (guideId: string, kind: LessonKind, targetId: string) => void;
  viewLesson: (guideId: string, branchId: string, ply: number) => void;
  startLesson: (guideId: string, kind: LessonKind, targetId: string, restart?: boolean) => void;
  helpLesson: (key: string, showHint?: boolean) => void;
  answerLesson: (key: string, move: string) => void;
  wrongLesson: (key: string) => void;
  /** Leaving opening lessons part-way: each unfinished one starts again from its first move. */
  leaveLessons: () => void;
  /** Opens a Learn lesson, resuming it if it was left part-way; false while it is locked. */
  startCourse: (lessonId: string) => boolean;
  /** Finishes the current step with its slips; after the last step the lesson's stars are saved. */
  finishCourseStep: (slips: number) => void;
  /** Leaves a finished lesson's summary. */
  closeCourse: () => void;
  /** Leaving a Learn lesson part-way: it starts again from step 1. */
  leaveCourse: () => void;
  markStreakShown: (day: string) => void;
  /** Saves every milestone tier now reached and returns the ones that are new. */
  awardMilestones: (today: string) => EarnedMilestone[];
}

export const useProgressStore = create<ProgressStore>()(
  persist(
    (set, get) => ({
      ...emptyProgress(),
      hydrated: false,
      storageIssue: false,
      startPractice(mode = 'daily') {
        if (!get().hydrated) return false;
        const active = get().currentSession;
        if (active && active.phase !== 'complete') return true;
        const now = new Date();
        const today = dateKey(now);
        const dailyDone = get().completions.some(
          (completion) => completion.dateKey === today && completion.mode === 'daily',
        );
        const selectedMode = mode === 'daily' && dailyDone ? 'extra' : mode;
        const id =
          selectedMode === 'daily'
            ? `daily-${today}`
            : `${selectedMode}-${now.getTime()}-${Math.random().toString(36).slice(2, 8)}`;
        const session = makeSession(id, selectedMode, today, get().attempts, get().level ?? 1);
        if (!session.puzzleIds.length) return false;
        set({ currentSession: session });
        return true;
      },
      setLevel(level) {
        const session = get().currentSession;
        const rating = get().rating;
        const start = startingRating(level);
        // A rating already inside the chosen level stays; otherwise it starts again from that level.
        const kept = rating && levelForRating(rating.value) === level;
        set({
          level,
          rating: kept ? rating : { ...start, best: Math.max(rating?.best ?? 0, start.best) },
          currentSession: session && relevelSession(session, get().attempts, level),
        });
      },
      startSkill(theme, rung) {
        if (!get().hydrated) return false;
        const active = get().currentSession;
        if (active && active.phase !== 'complete') {
          return active.skill?.theme === theme && active.skill.rung === rung;
        }
        const now = new Date();
        const level = get().level ?? 1;
        const run = get().skillProgress[level]?.[theme]?.runs ?? 0;
        const session = makeSession(
          `skill-${theme}-${rung}-${now.getTime()}`,
          'skill',
          dateKey(now),
          get().attempts,
          level,
          { theme, rung, run, level },
        );
        if (session.puzzleIds.length !== RUNG_SIZE) return false;
        set({ currentSession: session });
        return true;
      },
      startRoute() {
        if (!get().hydrated) return false;
        const active = get().currentSession;
        if (active && active.phase !== 'complete') return active.mode === 'route';
        const today = dateKey();
        if (get().routeRuns.some((run) => run.dateKey === today)) return false;
        set({
          currentSession: makeRouteSession(
            `route-${today}`,
            today,
            get().attempts,
            get().level ?? 1,
          ),
        });
        return true;
      },
      chooseRoute(steep) {
        const session = get().currentSession;
        if (session) set({ currentSession: chooseFork(session, steep) });
      },
      updateSettings(patch) {
        set({ settings: { ...get().settings, ...patch } });
      },
      recordVision(side, score) {
        set({ visionScores: recordScore(get().visionScores, side, score) });
      },
      recordGame(game) {
        if (!game.result) return;
        // A won position is practice, not a game: only a win is kept, apart from the game record.
        if (game.positionId) {
          const win = positionWinFor(game);
          if (win) set({ positionWins: addPositionWin(get().positionWins, win) });
        } else set({ gameResults: addRecord(get().gameResults, recordFor(game)) });
      },
      recordSprint(run) {
        if (run.phase !== 'over') return;
        const { sprintRuns, sprintBests } = get();
        set({
          sprintRuns: addSprintRecord(sprintRuns, sprintRecordFor(run)),
          sprintBests: {
            ...sprintBests,
            [run.mode]: Math.max(sprintBests[run.mode] ?? 0, run.solved),
          },
        });
      },
      setSprintMode(mode) {
        set({ sprintMode: mode });
      },
      answer(move) {
        const session = get().currentSession;
        if (!session || session.phase !== 'solve') return;
        const puzzle = puzzleById[session.puzzleIds[session.index]];
        const next = applyAnswer(session, puzzle, move);
        if (next === session) return;
        if (next.phase === 'feedback') {
          const { attempt, ...recorded } = recordAttempt(
            get(),
            attemptFor(session, puzzle.id, new Date()),
          );
          set({ ...recorded, currentSession: { ...next, results: [...session.results, attempt] } });
        } else set({ currentSession: next });
      },
      hint() {
        const session = get().currentSession;
        if (session?.phase === 'solve' && !session.route?.choosing && !session.wrongMove)
          set({
            currentSession: {
              ...session,
              hintsShown: Math.min(3, session.hintsShown + 1),
              usedHelp: true,
              lastWrong: false,
            },
          });
      },
      reveal() {
        const session = get().currentSession;
        if (session?.phase === 'solve' && !session.route?.choosing && !session.wrongMove)
          set({
            currentSession: {
              ...session,
              phase: 'replay',
              ply: 0,
              hintsShown: 3,
              usedHelp: true,
              lastWrong: false,
            },
          });
      },
      replayStep(delta) {
        const session = get().currentSession;
        if (session?.phase !== 'replay') return;
        const puzzle = puzzleById[session.puzzleIds[session.index]];
        const ply = Math.max(0, Math.min(puzzle.moves.length, session.ply + delta));
        if (ply === puzzle.moves.length) {
          const { attempt, ...recorded } = recordAttempt(get(), {
            ...attemptFor(session, puzzle.id, new Date()),
            independent: false,
          });
          set({
            ...recorded,
            currentSession: {
              ...session,
              ply,
              phase: 'feedback',
              acceptedFen: positionAfter(puzzle.fen, puzzle.moves),
              acceptedMove: puzzle.moves.at(-1)!,
              results: [...session.results, attempt],
            },
          });
        } else set({ currentSession: { ...session, ply } });
      },
      undoWrongMove() {
        const session = get().currentSession;
        if (session) set({ currentSession: undoWrongMove(session) });
      },
      resetPuzzle() {
        const session = get().currentSession;
        if (session?.wrongMove) set({ currentSession: restartPuzzle(session) });
      },
      continuePractice() {
        const session = get().currentSession;
        if (session?.phase !== 'feedback') return false;
        const next = nextPuzzle(session);
        if (next.phase === 'complete') {
          const completion = {
            id: next.id,
            dateKey: dateKey(),
            independent: next.results.filter((result) => result.independent).length,
            total: next.results.length,
            mode: next.mode,
          };
          set({
            currentSession: next,
            completions: [...get().completions.filter((item) => item.id !== next.id), completion],
          });
          if (next.route) {
            set({
              routeRuns: recordRun(get().routeRuns, {
                dateKey: next.dateKey,
                score: routeScore(next.route.taken, next.results),
                steepTaken: next.route.taken.length,
                level: get().level ?? 1,
              }),
            });
          }
          if (next.skill) {
            const { theme, rung, level } = next.skill;
            const atLevel = get().skillProgress[level] ?? {};
            const progress = atLevel[theme] ?? { cleared: [], runs: 0 };
            const cleared =
              rungCleared(completion.independent) && !progress.cleared.includes(rung)
                ? [...progress.cleared, rung].sort()
                : progress.cleared;
            set({
              skillProgress: {
                ...get().skillProgress,
                [level]: { ...atLevel, [theme]: { cleared, runs: progress.runs + 1 } },
              },
            });
          }
          return true;
        }
        set({ currentSession: next });
        return false;
      },
      leavePractice() {
        const session = get().currentSession;
        if (session) set({ currentSession: restartPuzzle(session) });
      },
      saveGuide(id, patch) {
        const guide = guideById[id];
        if (!guide) return;
        const existing = get().guideProgress[id] ?? {
          viewedPly: 0,
          practicePly: guide.side === 'b' ? 1 : 0,
          completedAt: null,
        };
        const merged = { ...existing, ...patch };
        merged.viewedPly = Math.max(0, Math.min(guide.moves.length, merged.viewedPly));
        merged.practicePly = Math.max(0, Math.min(guide.moves.length, merged.practicePly));
        set({ guideProgress: { ...get().guideProgress, [id]: merged } });
      },
      selectLesson(guideId, kind, targetId) {
        if (!get().hydrated || !lessonTarget(guideId, kind, targetId)) return;
        const progress = get().lessonProgress;
        const key = lessonKey(kind, guideId, targetId);
        set({
          lessonProgress: {
            ...progress,
            selected: {
              ...progress.selected,
              [guideId]: key,
            },
          },
        });
      },
      viewLesson(guideId, branchId, ply) {
        const branch = branchForGuide(guideId, branchId);
        if (!get().hydrated || !branch) return;
        const key = lessonKey('branch', guideId, branchId);
        get().helpLesson(key, false);
        const progress = get().lessonProgress;
        const viewedPly = Math.max(0, Math.min(branch.moves.length, ply));
        set({ lessonProgress: { ...progress, viewed: { ...progress.viewed, [key]: viewedPly } } });
        if (branchId === 'main') get().saveGuide(guideId, { viewedPly });
      },
      startLesson(guideId, kind, targetId, restart = false) {
        if (!get().hydrated) return;
        get().selectLesson(guideId, kind, targetId);
        const progress = get().lessonProgress;
        const key = lessonKey(kind, guideId, targetId);
        const existing = progress.sessions[key];
        if (existing && !restart) {
          return;
        }
        const session = beginLesson(guideId, kind, targetId, progress.attempts, new Date());
        if (!session) return;
        set({
          lessonProgress: {
            ...progress,
            sessions: { ...progress.sessions, [key]: session },
            selected: { ...progress.selected, [guideId]: key },
          },
        });
      },
      helpLesson(key, showHint = true) {
        const progress = get().lessonProgress;
        const session = progress.sessions[key];
        if (!session || session.phase !== 'solve') return;
        set({
          lessonProgress: {
            ...progress,
            sessions: {
              ...progress.sessions,
              [key]: { ...session, usedHelp: true, hintShown: showHint || session.hintShown },
            },
          },
        });
      },
      wrongLesson(key) {
        const progress = get().lessonProgress;
        const session = progress.sessions[key];
        if (!session || session.phase !== 'solve') return;
        set({
          lessonProgress: {
            ...progress,
            sessions: {
              ...progress.sessions,
              [key]: wrongLessonMove(session),
            },
          },
        });
      },
      answerLesson(key, move) {
        const progress = get().lessonProgress;
        const session = progress.sessions[key];
        if (!session || session.phase !== 'solve') return;
        const answered = answerLesson(session, move);
        const nextKey = lessonKey(answered.kind, answered.guideId, answered.targetId);
        const destination = progress.sessions[nextKey];
        // Moving into a variation left unfinished earlier: carry on here, keeping its earlier help.
        const next =
          nextKey !== key && destination?.phase === 'solve' && destination.id !== session.id
            ? {
                ...answered,
                usedHelp: answered.usedHelp || destination.usedHelp,
                mistakes: answered.mistakes + destination.mistakes,
              }
            : answered;
        const sessions = { ...progress.sessions };
        if (nextKey !== key) delete sessions[key];
        sessions[nextKey] = next;
        const result = next.phase === 'complete' ? lessonAttempt(next, new Date()) : undefined;
        const attempts =
          result && !progress.attempts.some((attempt) => attempt.id === result.id)
            ? [...progress.attempts, result]
            : progress.attempts;
        set({
          lessonProgress: {
            ...progress,
            attempts,
            sessions,
            selected: { ...progress.selected, [next.guideId]: nextKey },
          },
        });
        if (next.kind === 'branch' && next.targetId === 'main') {
          get().saveGuide(next.guideId, {
            practicePly: next.ply,
            ...(result ? { completedAt: result.completedAt } : {}),
          });
        } else if (next.kind === 'branch' && result) {
          get().saveGuide(next.guideId, { completedAt: result.completedAt });
        }
      },
      leaveLessons() {
        const progress = get().lessonProgress;
        const sessions = Object.fromEntries(
          Object.entries(progress.sessions).map(([key, session]) => [key, restartLesson(session)]),
        );
        set({ lessonProgress: { ...progress, sessions } });
      },
      startCourse(lessonId) {
        if (!get().hydrated || !courseLessonById[lessonId]) return false;
        const progress = get().courseProgress;
        if (progress.current?.lessonId === lessonId) return true;
        if (lessonStatus(lessonId, bestStars(progress.results)) === 'locked') return false;
        set({ courseProgress: { ...progress, current: { lessonId, step: 0, slips: 0 } } });
        return true;
      },
      finishCourseStep(slips) {
        const progress = get().courseProgress;
        const current = progress.current;
        const entry = current && courseLessonById[current.lessonId];
        if (!current || !entry || current.step >= entry.lesson.steps.length) return;
        const next = { ...current, step: current.step + 1, slips: current.slips + slips };
        if (next.step < entry.lesson.steps.length) {
          set({ courseProgress: { ...progress, current: next } });
          return;
        }
        const now = new Date();
        set({
          courseProgress: {
            current: next,
            results: [
              ...progress.results,
              {
                id: `${current.lessonId}-${now.getTime()}`,
                lessonId: current.lessonId,
                stars: starsForSlips(next.slips),
                dateKey: dateKey(now),
                completedAt: now.toISOString(),
              },
            ],
          },
        });
      },
      closeCourse() {
        const progress = get().courseProgress;
        const current = progress.current;
        const entry = current && courseLessonById[current.lessonId];
        if (current && entry && current.step >= entry.lesson.steps.length)
          set({ courseProgress: { ...progress, current: null } });
      },
      leaveCourse() {
        const progress = get().courseProgress;
        set({ courseProgress: { ...progress, current: restartCourseRun(progress.current) } });
      },
      markStreakShown(day) {
        set({ streakShownOn: day });
      },
      awardMilestones(today) {
        const state = get();
        const earned = newlyEarned(milestoneValues(state), state.earnedMilestones, today);
        if (earned.length) set({ earnedMilestones: [...state.earnedMilestones, ...earned] });
        return earned;
      },
    }),
    {
      name: PROGRESS_KEY,
      version: 1,
      storage: createJSONStorage(() => progressStorage),
      partialize: ({
        attempts,
        completions,
        currentSession,
        guideProgress,
        lessonProgress,
        level,
        rating,
        skillProgress,
        visionScores,
        routeRuns,
        courseProgress,
        gameResults,
        sprintRuns,
        sprintBests,
        sprintMode,
        positionWins,
        earnedMilestones,
        settings,
        streakShownOn,
      }) => ({
        attempts,
        completions,
        currentSession,
        guideProgress,
        lessonProgress,
        level,
        rating,
        skillProgress,
        visionScores,
        routeRuns,
        courseProgress,
        gameResults,
        sprintRuns,
        sprintBests,
        sprintMode,
        positionWins,
        earnedMilestones,
        settings,
        streakShownOn,
      }),
      onRehydrateStorage: () => () => {
        useProgressStore.setState({ hydrated: true });
      },
    },
  ),
);

reportStorageIssues(() => {
  if (!useProgressStore.getState().storageIssue) useProgressStore.setState({ storageIssue: true });
});
