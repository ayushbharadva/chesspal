import { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { router } from 'expo-router';
import * as Notifications from 'expo-notifications';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Alert, Linking } from 'react-native';
import { renderHook } from '@testing-library/react-native';
import { act, cleanup, fireEvent, renderRouter, screen } from 'expo-router/testing-library';

import { guideById, puzzleById, puzzles } from '@/content';
import { courseLessonById, courseLessons } from '@/content/course';
import { refutationsAt } from '@/content/refutations';
import { coursePuzzles } from '@/course/steps';
import { skillById } from '@/content/skills';
import { branchForGuide, transfersForGuide } from '@/content/lessons';
import {
  answerLesson,
  beginLesson,
  lessonAttempt,
  lessonKey,
  restartLesson,
} from '@/learning/lesson';
import { describeMove, INITIAL_POSITION, legalMoves, playMove, readPosition } from '@/chess';
import * as engine from '@/chess/engine';
import { checkPuzzleMove } from '@/content/validate';
import { MILESTONES } from '@/milestones/milestones';
import { reminderTimes } from '@/reminders/schedule';
import { pickPuzzle } from '@/sprint/sprint';
import { useColorSchemeName } from '@/hooks/use-theme';
import { useProgressStore } from '@/progress/store';
import { emptyProgress } from '@/progress/types';
import { flushProgressWrites, PROGRESS_KEY } from '@/storage/storage';
import { dateKey } from '@/utils/date-key';
import { wrongMoveMessage } from '@/workout/refutation';
import { startingRating } from '@/workout/rating';
import { reviewQueue, reviewSchedule } from '@/workout/review';
import { makeSession } from '@/workout/session';

// Openings are switched off in the app; most tests still cover them, so they start switched on.
let mockShowOpenings = true;
jest.mock('@/constants/features', () => ({
  get SHOW_OPENINGS() {
    return mockShowOpenings;
  },
}));

/** Every milestone tier, so finishing practice in tests about other screens celebrates nothing. */
function allMilestones() {
  return MILESTONES.flatMap((milestone) =>
    milestone.goals.map((_, index) => ({
      milestoneId: milestone.id,
      tier: index + 1,
      dateKey: dateKey(),
    })),
  );
}
async function renderApp(initialUrl = '/') {
  const rendering = renderRouter('./src/app', { initialUrl });
  await rendering;
  return { getPathname: () => rendering.getPathname() };
}
async function move(uci: string) {
  await fireEvent.press(screen.getByTestId(`square-${uci.slice(0, 2)}`));
  await fireEvent.press(screen.getByTestId(`square-${uci.slice(2, 4)}`));
}
beforeEach(async () => {
  mockShowOpenings = true;
  await flushProgressWrites();
  await AsyncStorage.clear();
  await useProgressStore.persist.rehydrate();
  useProgressStore.setState({
    ...emptyProgress(),
    level: 1,
    rating: startingRating(1),
    // Most tests are about other screens; the streak, milestone and coach tests turn these back on.
    streakShownOn: dateKey(),
    earnedMilestones: allMilestones(),
    settings: { ...emptyProgress().settings, coach: false },
    hydrated: true,
    storageIssue: false,
  });
});
afterEach(async () => {
  await flushProgressWrites();
});

it('completes five real puzzles, shows results and allows more practice', async () => {
  const app = await renderApp();
  await fireEvent.press(screen.getByRole('button', { name: 'Start puzzles' }));
  expect(app.getPathname()).toBe('/workout');
  expect(screen.getByText('Puzzle 1 of 5 · Beginner')).toBeOnTheScreen();
  for (let index = 0; index < 5; index += 1) {
    const session = useProgressStore.getState().currentSession!;
    const puzzle = puzzleById[session.puzzleIds[index]];
    for (let ply = 0; ply < puzzle.moves.length; ply += 2) await move(puzzle.moves[ply]);
    await fireEvent.press(
      screen.getByRole('button', { name: index === 4 ? 'See results' : 'Next puzzle' }),
    );
  }
  expect(app.getPathname()).toBe('/result');
  expect(screen.getByText('5 / 5')).toBeOnTheScreen();
  expect(useProgressStore.getState().attempts).toHaveLength(5);
  await fireEvent.press(screen.getByRole('button', { name: 'More puzzles' }));
  expect(app.getPathname()).toBe('/workout');
  expect(useProgressStore.getState().currentSession!.mode).toBe('extra');
});

it('starts an unfinished puzzle over after leaving the round, keeping its help', async () => {
  const app = await renderApp();
  await fireEvent.press(screen.getByRole('button', { name: 'Start puzzles' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Hint' }));
  const session = useProgressStore.getState().currentSession!;
  const puzzle = puzzleById[session.puzzleIds[0]];
  const wrong = legalMoves(puzzle.fen).find(
    (candidate) =>
      candidate.uci !== puzzle.moves[0] && !playMove(puzzle.fen, candidate.uci).checkmate,
  )!;
  await move(wrong.uci);
  expect(useProgressStore.getState().currentSession).toMatchObject({
    hintsShown: 1,
    usedHelp: true,
    mistakes: 1,
  });
  await act(() => router.back());
  expect(app.getPathname()).toBe('/');
  expect(useProgressStore.getState().currentSession).toMatchObject({
    index: 0,
    ply: 0,
    hintsShown: 0,
    lastWrong: false,
    usedHelp: true,
    mistakes: 1,
  });
  await fireEvent.press(screen.getByRole('button', { name: 'Resume puzzles' }));
  expect(app.getPathname()).toBe('/workout');
  expect(screen.queryByText('Hint 1')).not.toBeOnTheScreen();
  expect(screen.queryByText('Not quite. Try again.')).not.toBeOnTheScreen();
});

it('answers a wrong move with the reply and a reason, then resets the puzzle', async () => {
  await renderApp();
  await fireEvent.press(screen.getByRole('button', { name: 'Start puzzles' }));
  const session = useProgressStore.getState().currentSession!;
  const puzzle = puzzleById[session.puzzleIds[0]];
  const [wrong, refutation] = [...refutationsAt(puzzle.id, 0)!].find(
    ([, candidate]) => candidate.reply,
  )!;
  await move(wrong);
  expect(screen.getByText('Not quite.')).toBeOnTheScreen();
  expect(screen.getByText(wrongMoveMessage(puzzle, 0, wrong, refutation, true))).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'Hint' })).not.toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'Back one move' })).not.toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Reset' }));
  expect(screen.queryByText('Not quite.')).not.toBeOnTheScreen();
  for (let ply = 0; ply < puzzle.moves.length; ply += 2) await move(puzzle.moves[ply]);
  expect(useProgressStore.getState().attempts.at(-1)).toMatchObject({
    puzzleId: puzzle.id,
    independent: false,
  });
});

it('takes back a wrong second move with Back one move, keeping the first', async () => {
  const puzzle = puzzles.find((candidate) => candidate.moves.length === 3)!;
  useProgressStore.setState({
    currentSession: { ...makeSession('two-moves', 'extra', dateKey(), []), puzzleIds: [puzzle.id] },
  });
  await renderApp('/workout');
  await move(puzzle.moves[0]);
  const [wrong] = [...refutationsAt(puzzle.id, 2)!].find(([, candidate]) => candidate.reply)!;
  await move(wrong);
  expect(screen.getByText('Not quite.')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Back one move' }));
  expect(screen.queryByText('Not quite.')).not.toBeOnTheScreen();
  expect(useProgressStore.getState().currentSession).toMatchObject({
    ply: 2,
    wrongMove: null,
    mistakes: 1,
  });
  await move(puzzle.moves[2]);
  expect(useProgressStore.getState().attempts.at(-1)).toMatchObject({
    puzzleId: puzzle.id,
    independent: false,
  });
});

it('records solution replay as assisted and keeps completion idempotent', async () => {
  await renderApp();
  await fireEvent.press(screen.getByRole('button', { name: 'Start puzzles' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Show answer' }));
  while (useProgressStore.getState().currentSession?.phase === 'replay')
    await fireEvent.press(screen.getByRole('button', { name: 'Next move' }));
  expect(useProgressStore.getState().attempts[0].independent).toBe(false);
  const count = useProgressStore.getState().attempts.length;
  useProgressStore.getState().answer('a1a1');
  expect(useProgressStore.getState().attempts).toHaveLength(count);
});

it('opens an independently solved due puzzle from Home and persists its next review', async () => {
  const now = new Date();
  const previousDay = new Date(now);
  previousDay.setDate(previousDay.getDate() - 1);
  const nextReview = new Date(now);
  nextReview.setDate(nextReview.getDate() + 3);
  const puzzle = Object.values(puzzleById)[0];
  const previousAttempt = {
    id: 'legacy-independent',
    puzzleId: puzzle.id,
    independent: true,
    dateKey: dateKey(previousDay),
    completedAt: previousDay.toISOString(),
  };
  await flushProgressWrites();
  await AsyncStorage.setItem(
    PROGRESS_KEY,
    JSON.stringify({
      version: 1,
      state: {
        ...emptyProgress(),
        level: 1,
        attempts: [previousAttempt],
        streakShownOn: dateKey(now),
      },
    }),
  );
  await useProgressStore.persist.rehydrate();
  const app = await renderApp();
  expect(screen.getByText('Try earlier puzzles again')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Review 1 puzzle' }));
  expect(app.getPathname()).toBe('/workout');
  expect(useProgressStore.getState().currentSession).toMatchObject({
    mode: 'review',
    puzzleIds: [puzzle.id],
  });
  for (let ply = 0; ply < puzzle.moves.length; ply += 2) await move(puzzle.moves[ply]);
  await fireEvent.press(screen.getByRole('button', { name: 'See results' }));
  expect(screen.getByText('1 / 1')).toBeOnTheScreen();
  expect(useProgressStore.getState().attempts.at(-1)?.independent).toBe(true);
  await flushProgressWrites();
  const savedRaw = await AsyncStorage.getItem(PROGRESS_KEY);
  await act(async () => {
    useProgressStore.setState({ ...emptyProgress(), level: 1 });
    await flushProgressWrites();
    await AsyncStorage.setItem(PROGRESS_KEY, savedRaw!);
    await useProgressStore.persist.rehydrate();
  });
  const restored = useProgressStore.getState();
  expect(restored.attempts).toHaveLength(2);
  expect(reviewSchedule(restored.attempts).get(puzzle.id)?.dueDate).toBe(dateKey(nextReview));
  expect(reviewQueue(restored.attempts, dateKey(now))).toEqual([]);
  await fireEvent.press(screen.getByRole('button', { name: 'Done' }));
  expect(app.getPathname()).toBe('/');
  expect(screen.queryByRole('button', { name: /Review \d+ puzzles?/ })).not.toBeOnTheScreen();
});

it.each(['italian-game', 'caro-kann', 'queens-gambit'])(
  'plays a complete sourced guide: %s',
  async (id) => {
    await renderApp(`/lesson/${id}`);
    await fireEvent.press(screen.getByRole('button', { name: 'Play' }));
    const guide = guideById[id];
    for (let ply = guide.side === 'b' ? 1 : 0; ply < guide.moves.length; ply += 2)
      await move(guide.moves[ply]);
    expect(useProgressStore.getState().guideProgress[id].completedAt).not.toBeNull();
    expect(screen.getByText('Line complete')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Done' }));
    expect(screen.getByRole('header', { name: 'Openings' })).toBeOnTheScreen();
  },
);

it('restores a saved session and displays real progress', async () => {
  useProgressStore.getState().startPractice();
  useProgressStore.getState().hint();
  await flushProgressWrites();
  const savedId = useProgressStore.getState().currentSession!.id;
  const savedRaw = await AsyncStorage.getItem(PROGRESS_KEY);
  useProgressStore.setState({ currentSession: null });
  await flushProgressWrites();
  await AsyncStorage.setItem(PROGRESS_KEY, savedRaw!);
  await useProgressStore.persist.rehydrate();
  expect(useProgressStore.getState().currentSession?.id).toBe(savedId);
  const app = await renderApp();
  await fireEvent.press(screen.getByRole('button', { name: /^Progress, tab/ }));
  expect(app.getPathname()).toBe('/progress');
  expect(screen.getByLabelText('Puzzles played: 0')).toBeOnTheScreen();
});

it('fades branch help, restarts an interrupted recall with its mistakes and records retries honestly', async () => {
  await renderApp('/lesson/italian-game');
  const branch = branchForGuide('italian-game', 'evans-gambit')!;
  await fireEvent.press(screen.getByRole('button', { name: `Choose ${branch.title}` }));
  await fireEvent.press(screen.getByRole('button', { name: 'Play' }));
  expect(screen.getByText('With hints')).toBeOnTheScreen();
  expect(screen.getByText(describeMove(INITIAL_POSITION, branch.moves[0]))).toBeOnTheScreen();
  for (let ply = 0; ply < branch.moves.length; ply += 2) await move(branch.moves[ply]);
  expect(useProgressStore.getState().lessonProgress.attempts.at(-1)?.independent).toBe(false);
  await fireEvent.press(screen.getByRole('button', { name: 'Play it from memory' }));
  expect(screen.getByText('From memory')).toBeOnTheScreen();
  expect(screen.queryByText(describeMove(INITIAL_POSITION, branch.moves[0]))).not.toBeOnTheScreen();
  expect(screen.queryByText(branch.notes[0])).not.toBeOnTheScreen();
  await move('g1h3');
  expect(screen.getByText(/not the move in this line/)).toBeOnTheScreen();
  await move(branch.moves[0]);
  const key = lessonKey('branch', 'italian-game', branch.id);
  await flushProgressWrites();
  const raw = await AsyncStorage.getItem(PROGRESS_KEY);
  await act(async () => {
    useProgressStore.setState(emptyProgress());
    await flushProgressWrites();
    await AsyncStorage.setItem(PROGRESS_KEY, raw!);
    await useProgressStore.persist.rehydrate();
  });
  expect(useProgressStore.getState().lessonProgress.sessions[key]).toMatchObject({
    ply: 0,
    mistakes: 1,
    scaffold: 'recall',
  });
  for (let ply = 0; ply < branch.moves.length; ply += 2) await move(branch.moves[ply]);
  expect(useProgressStore.getState().lessonProgress.attempts).toHaveLength(2);
  expect(useProgressStore.getState().lessonProgress.attempts.at(-1)?.independent).toBe(false);
  expect(useProgressStore.getState().attempts).toEqual([]);
});

it('returns to the requested main branch after playing a supported alternate', async () => {
  await renderApp('/lesson/italian-game');
  const main = branchForGuide('italian-game', 'main')!;
  const alternate = branchForGuide('italian-game', 'evans-gambit')!;
  const mainKey = lessonKey('branch', 'italian-game', 'main');
  const alternateKey = lessonKey('branch', 'italian-game', 'evans-gambit');
  await fireEvent.press(screen.getByRole('button', { name: 'Play' }));
  for (const ply of [0, 2, 4, 6]) await move(alternate.moves[ply]);
  expect(useProgressStore.getState().lessonProgress.selected['italian-game']).toBe(alternateKey);
  expect(useProgressStore.getState().lessonProgress.sessions[alternateKey]).toMatchObject({
    targetId: 'evans-gambit',
    ply: 8,
  });
  await fireEvent.press(screen.getByRole('button', { name: 'Choose Main line' }));
  expect(screen.getByText(main.description)).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Play' }));
  expect(useProgressStore.getState().lessonProgress.sessions[mainKey]).toMatchObject({
    targetId: 'main',
    ply: 0,
  });
  for (let ply = 0; ply < main.moves.length; ply += 2) await move(main.moves[ply]);
  expect(useProgressStore.getState().lessonProgress.attempts.at(-1)?.targetId).toBe('main');
  expect(useProgressStore.getState().lessonProgress.sessions[alternateKey].ply).toBe(8);
  await fireEvent.press(screen.getByRole('button', { name: `Choose ${alternate.title}` }));
  await fireEvent.press(screen.getByRole('button', { name: 'Play' }));
  for (let ply = 8; ply < alternate.moves.length; ply += 2) await move(alternate.moves[ply]);
  expect(
    useProgressStore.getState().lessonProgress.attempts.map((attempt) => attempt.targetId),
  ).toEqual(['main', 'evans-gambit']);
});

it('carries on into a variation left part-way, keeping its earlier help', async () => {
  const now = new Date();
  const mainKey = lessonKey('branch', 'italian-game', 'main');
  const alternateKey = lessonKey('branch', 'italian-game', 'evans-gambit');
  const alternate = branchForGuide('italian-game', 'evans-gambit')!;
  let guided = beginLesson('italian-game', 'branch', 'evans-gambit', [], now)!;
  for (let ply = 0; ply < alternate.moves.length; ply += 2)
    guided = answerLesson(guided, alternate.moves[ply]);
  const first = lessonAttempt(guided, now);
  let left = beginLesson('italian-game', 'branch', 'evans-gambit', [first], now)!;
  for (const ply of [0, 2, 4, 6, 8]) left = answerLesson(left, alternate.moves[ply]);
  left = restartLesson({ ...left, usedHelp: true, hintShown: true, mistakes: 2 });
  let main = beginLesson('italian-game', 'branch', 'main', [], now)!;
  for (const ply of [0, 2, 4]) main = answerLesson(main, alternate.moves[ply]);
  useProgressStore.setState({
    lessonProgress: {
      ...emptyProgress().lessonProgress,
      attempts: [first],
      sessions: { [mainKey]: main, [alternateKey]: left },
      selected: { 'italian-game': mainKey },
    },
  });
  await renderApp('/lesson/italian-game');
  await move('b2b4');
  expect(useProgressStore.getState().lessonProgress.sessions[mainKey]).toBeUndefined();
  expect(useProgressStore.getState().lessonProgress.sessions[alternateKey]).toMatchObject({
    id: main.id,
    ply: 8,
    usedHelp: true,
    mistakes: 2,
  });
  for (const ply of [8, 10]) await move(alternate.moves[ply]);
  expect(useProgressStore.getState().lessonProgress.attempts).toHaveLength(2);
  expect(useProgressStore.getState().lessonProgress.attempts.at(-1)?.independent).toBe(false);
});

it('tests a separate position, reveals its explanation after answering and tracks optional help', async () => {
  await renderApp('/lesson/italian-game');
  const exercise = transfersForGuide('italian-game')[0];
  await fireEvent.press(screen.getByRole('button', { name: `Try ${exercise.title}` }));
  expect(screen.queryByText(exercise.explanation)).not.toBeOnTheScreen();
  await move(exercise.answers[0]);
  expect(screen.getByText(exercise.explanation)).toBeOnTheScreen();
  expect(screen.getByText('Solved on your own!')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Try again without hints' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Hint' }));
  expect(screen.getByText(exercise.hint)).toBeOnTheScreen();
  await move(exercise.answers[0]);
  expect(
    useProgressStore.getState().lessonProgress.attempts.map((attempt) => attempt.independent),
  ).toEqual([true, false]);
});

it('opens a delayed learning review through Learn in recall mode', async () => {
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  const attempt = {
    id: 'guided-yesterday',
    guideId: 'italian-game',
    targetId: 'main',
    kind: 'branch' as const,
    independent: false,
    dateKey: dateKey(yesterday),
    completedAt: yesterday.toISOString(),
  };
  useProgressStore.setState({
    lessonProgress: { ...emptyProgress().lessonProgress, attempts: [attempt] },
  });
  const app = await renderApp('/openings');
  await fireEvent.press(screen.getByRole('button', { name: 'Review Italian Game: Main line' }));
  expect(app.getPathname()).toBe('/lesson/italian-game');
  expect(screen.getByText('From memory')).toBeOnTheScreen();
});

it('distinguishes main-line reviews from two different opening guides', async () => {
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  const attempts = ['italian-game', 'caro-kann'].map((guideId) => ({
    id: `${guideId}-yesterday`,
    guideId,
    targetId: 'main',
    kind: 'branch' as const,
    independent: false,
    dateKey: dateKey(yesterday),
    completedAt: yesterday.toISOString(),
  }));
  useProgressStore.setState({ lessonProgress: { ...emptyProgress().lessonProgress, attempts } });
  const app = await renderApp('/openings');
  expect(screen.getByRole('button', { name: 'Review Italian Game: Main line' })).toBeOnTheScreen();
  await fireEvent.press(
    screen.getByRole('button', { name: 'Review Caro-Kann Defence: Main line' }),
  );
  expect(app.getPathname()).toBe('/lesson/caro-kann');
  expect(screen.getByText('Caro-Kann Defence')).toBeOnTheScreen();
});

it('connects Home to a demonstration, related application and lesson-only activity', async () => {
  const app = await renderApp();
  await fireEvent.press(screen.getByRole('button', { name: 'Start lesson' }));
  expect(app.getPathname()).toBe('/lesson/italian-game');
  expect(screen.getByText('Move 0 of 12')).toBeOnTheScreen();
  expect(useProgressStore.getState().lessonProgress.attempts).toEqual([]);
  expect(useProgressStore.getState().lessonProgress.sessions).toEqual({});
  await fireEvent.press(screen.getByRole('button', { name: 'Play' }));
  const branch = branchForGuide('italian-game', 'main')!;
  for (let ply = 0; ply < branch.moves.length; ply += 2) await move(branch.moves[ply]);
  await act(() => router.back());
  expect(app.getPathname()).toBe('/');
  expect(screen.getByText('1 day of practice')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Start puzzles' })).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Try a new position' }));
  const exercise = transfersForGuide('italian-game')[0];
  expect(screen.getByText(exercise.prompt)).toBeOnTheScreen();
  expect(screen.queryByText(exercise.explanation)).not.toBeOnTheScreen();
  await move(exercise.answers[0]);
  expect(screen.getByText('Solved on your own!')).toBeOnTheScreen();
  await act(() => router.back());
  expect(screen.getByText('1 day of practice')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: /^Progress, tab/ }));
  expect(screen.getByLabelText('Puzzles played: 0')).toBeOnTheScreen();
  expect(screen.getByLabelText('Current streak: 1 day')).toBeOnTheScreen();
  expect(screen.getByLabelText('New positions solved: 1')).toBeOnTheScreen();
});

it('restarts an interrupted recalled lesson from Home after storage reload without resetting help', async () => {
  const now = new Date();
  const first = {
    id: 'earlier-guided',
    guideId: 'italian-game',
    kind: 'branch' as const,
    targetId: 'main',
    independent: false,
    dateKey: dateKey(now),
    completedAt: now.toISOString(),
  };
  let session = beginLesson('italian-game', 'branch', 'main', [first], now)!;
  session = { ...answerLesson(session, 'e2e4'), usedHelp: true, mistakes: 2 };
  const key = lessonKey('branch', 'italian-game', 'main');
  const saved = {
    ...emptyProgress(),
    level: 1,
    lessonProgress: {
      ...emptyProgress().lessonProgress,
      attempts: [first],
      sessions: { [key]: session },
      selected: { 'italian-game': key },
    },
  };
  await flushProgressWrites();
  await AsyncStorage.setItem(PROGRESS_KEY, JSON.stringify({ version: 1, state: saved }));
  await useProgressStore.persist.rehydrate();
  const app = await renderApp();
  await fireEvent.press(screen.getByRole('button', { name: 'Restart lesson' }));
  expect(app.getPathname()).toBe('/lesson/italian-game');
  expect(useProgressStore.getState().lessonProgress.sessions[key]).toEqual(restartLesson(session));
  expect(useProgressStore.getState().lessonProgress.sessions[key]).toMatchObject({
    ply: 0,
    usedHelp: true,
    mistakes: 2,
  });
  expect(screen.getByText('From memory')).toBeOnTheScreen();
  const branch = branchForGuide('italian-game', 'main')!;
  for (let ply = 0; ply < branch.moves.length; ply += 2) await move(branch.moves[ply]);
  expect(useProgressStore.getState().lessonProgress.attempts.at(-1)?.independent).toBe(false);
});

it('opens a due Home review in recall mode and records revisiting the demonstration as help', async () => {
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  const branch = branchForGuide('italian-game', 'main')!;
  let completed = beginLesson('italian-game', 'branch', 'main', [], yesterday)!;
  for (let ply = 0; ply < branch.moves.length; ply += 2)
    completed = answerLesson(completed, branch.moves[ply]);
  const key = lessonKey('branch', 'italian-game', 'main');
  const prior = lessonAttempt(completed, yesterday);
  useProgressStore.setState({
    lessonProgress: {
      ...emptyProgress().lessonProgress,
      attempts: [prior],
      sessions: { [key]: completed },
    },
  });
  const app = await renderApp();
  await fireEvent.press(screen.getByRole('button', { name: 'Review lesson' }));
  expect(app.getPathname()).toBe('/lesson/italian-game');
  expect(screen.getByText('From memory')).toBeOnTheScreen();
  expect(screen.queryByText(branch.notes[0])).not.toBeOnTheScreen();
  expect(useProgressStore.getState().lessonProgress.sessions[key].id).not.toBe(completed.id);
  expect(useProgressStore.getState().lessonProgress.sessions[key].usedHelp).toBe(false);
  await fireEvent.press(screen.getByRole('button', { name: 'Watch' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Play' }));
  for (let ply = 0; ply < branch.moves.length; ply += 2) await move(branch.moves[ply]);
  expect(useProgressStore.getState().lessonProgress.attempts.at(-1)?.independent).toBe(false);
});

it('holds back Home actions until saved progress is restored', async () => {
  useProgressStore.setState({ hydrated: false });
  await renderApp();
  const button = screen.getByRole('button', { name: 'Loading…' });
  expect(button).toBeDisabled();
  expect(screen.queryByRole('button', { name: 'Start lesson' })).not.toBeOnTheScreen();
  await fireEvent.press(button);
  expect(useProgressStore.getState().currentSession).toBeNull();
  expect(useProgressStore.getState().lessonProgress).toEqual(emptyProgress().lessonProgress);
});

it('updates Home recommendations when a mounted screen crosses local midnight', async () => {
  jest.useFakeTimers();
  try {
    const beforeMidnight = new Date(2026, 9, 27, 23, 59, 59);
    jest.setSystemTime(beforeMidnight);
    useProgressStore.setState({
      lessonProgress: {
        ...emptyProgress().lessonProgress,
        attempts: [
          {
            id: 'today-guided',
            guideId: 'italian-game',
            kind: 'branch',
            targetId: 'main',
            independent: false,
            dateKey: dateKey(beforeMidnight),
            completedAt: beforeMidnight.toISOString(),
          },
        ],
      },
    });
    await renderApp();
    expect(screen.getByRole('button', { name: 'Try a new position' })).toBeOnTheScreen();
    await act(async () => {
      jest.advanceTimersByTime(1000);
    });
    expect(screen.getByRole('button', { name: 'Review lesson' })).toBeOnTheScreen();
  } finally {
    await cleanup();
    jest.useRealTimers();
  }
});

it('welcomes a new player, asks for a level once, then starts practice at that level', async () => {
  useProgressStore.setState({ level: null });
  const app = await renderApp();
  expect(app.getPathname()).toBe('/welcome');
  await fireEvent.press(screen.getByRole('button', { name: 'Get started' }));
  await fireEvent.press(screen.getByRole('button', { name: /^Easy:/ }));
  expect(app.getPathname()).toBe('/');
  expect(useProgressStore.getState().level).toBe(2);
  expect(screen.getByText('Your first puzzles')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Start puzzles' }));
  expect(app.getPathname()).toBe('/workout');
  expect(screen.getByText('Tap or drag a piece to move.')).toBeOnTheScreen();
  const ids = useProgressStore.getState().currentSession!.puzzleIds;
  expect(ids.map((id) => puzzleById[id].level)).toEqual([1, 2, 2, 2, 3]);
});

it('clears a skill round with four independent solves and records it', async () => {
  const app = await renderApp('/skill/fork');
  expect(screen.getByText(skillById.fork.lookFor)).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Start warm-up' }));
  expect(app.getPathname()).toBe('/workout');
  expect(screen.getByText(/Puzzle 1 of 5 · Forks · Warm-up/)).toBeOnTheScreen();
  for (let index = 0; index < 5; index += 1) {
    const session = useProgressStore.getState().currentSession!;
    const puzzle = puzzleById[session.puzzleIds[index]];
    expect(puzzle.themes).toContain('fork');
    if (index === 0) await fireEvent.press(screen.getByRole('button', { name: 'Hint' }));
    for (let ply = 0; ply < puzzle.moves.length; ply += 2) await move(puzzle.moves[ply]);
    await fireEvent.press(
      screen.getByRole('button', { name: index === 4 ? 'See results' : 'Next puzzle' }),
    );
  }
  expect(app.getPathname()).toBe('/result');
  expect(screen.getByText('Round passed!')).toBeOnTheScreen();
  expect(screen.getByText('4 / 5')).toBeOnTheScreen();
  expect(useProgressStore.getState().skillProgress[1]?.fork).toEqual({ cleared: [1], runs: 1 });
  await fireEvent.press(screen.getByRole('button', { name: 'Next: at your level' }));
  expect(app.getPathname()).toBe('/workout');
  expect(screen.getByText('Find the best move')).toBeOnTheScreen();
});

it('hides openings from the tabs, Home and Progress while they are switched off', async () => {
  mockShowOpenings = false;
  await renderApp();
  expect(screen.getByRole('button', { name: /^Learn, tab/ })).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: /^Openings, tab/ })).toBeNull();
  expect(screen.queryByText('Openings')).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: /^Progress, tab/ }));
  expect(screen.getByText('Current streak')).toBeOnTheScreen();
  expect(screen.queryByText('Guides practiced')).toBeNull();
});

it('moves between tabs and returns to the starting tab after a round', async () => {
  const app = await renderApp();
  await fireEvent.press(screen.getByRole('button', { name: /^Openings, tab/ }));
  expect(app.getPathname()).toBe('/openings');
  await fireEvent.press(screen.getByRole('button', { name: /^Learn, tab/ }));
  expect(app.getPathname()).toBe('/learn');
  await fireEvent.press(screen.getByRole('button', { name: /^Puzzles, tab/ }));
  expect(app.getPathname()).toBe('/puzzles');
  await fireEvent.press(screen.getByRole('button', { name: 'Forks: 0 of 3 rounds passed' }));
  expect(app.getPathname()).toBe('/skill/fork');
  await fireEvent.press(screen.getByRole('button', { name: 'Start warm-up' }));
  for (let index = 0; index < 5; index += 1) {
    const session = useProgressStore.getState().currentSession!;
    const puzzle = puzzleById[session.puzzleIds[index]];
    for (let ply = 0; ply < puzzle.moves.length; ply += 2) await move(puzzle.moves[ply]);
    await fireEvent.press(
      screen.getByRole('button', { name: index === 4 ? 'See results' : 'Next puzzle' }),
    );
  }
  expect(screen.getByText('Round passed!')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Done' }));
  expect(app.getPathname()).toBe('/puzzles');
  // Skill progress belongs to the level it was earned at.
  expect(screen.getByRole('button', { name: 'Forks: 1 of 3 rounds passed' })).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Change' }));
  await fireEvent.press(screen.getByRole('button', { name: /^Expert:/ }));
  expect(app.getPathname()).toBe('/puzzles');
  expect(screen.getByRole('button', { name: 'Forks: 0 of 3 rounds passed' })).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Change' }));
  await fireEvent.press(screen.getByRole('button', { name: /^Beginner:/ }));
  expect(screen.getByRole('button', { name: 'Forks: 1 of 3 rounds passed' })).toBeOnTheScreen();
});

it('switches the unstarted puzzles of a round in progress when the level changes', async () => {
  const app = await renderApp();
  await fireEvent.press(screen.getByRole('button', { name: 'Start puzzles' }));
  expect(screen.getByText('Puzzle 1 of 5 · Beginner')).toBeOnTheScreen();
  const first = useProgressStore.getState().currentSession!;
  const puzzle = puzzleById[first.puzzleIds[0]];
  for (let ply = 0; ply < puzzle.moves.length; ply += 2) await move(puzzle.moves[ply]);
  await fireEvent.press(screen.getByRole('button', { name: 'Next puzzle' }));
  await act(() => router.back());
  await fireEvent.press(screen.getByRole('button', { name: /^Puzzles, tab/ }));
  await fireEvent.press(screen.getByRole('button', { name: 'Change' }));
  expect(screen.getByText(/haven't started in your current round will switch/)).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: /^Expert:/ }));
  const session = useProgressStore.getState().currentSession!;
  expect(session.puzzleIds[0]).toBe(puzzle.id);
  expect(session.puzzleIds.slice(1).map((id) => puzzleById[id].level)).toEqual([4, 5, 5, 5]);
  await fireEvent.press(screen.getByRole('button', { name: 'Resume puzzles' }));
  expect(app.getPathname()).toBe('/workout');
  expect(screen.getByText('Puzzle 2 of 5 · Hard')).toBeOnTheScreen();
});

it('plays a timed square trainer round and saves the score', async () => {
  jest.useFakeTimers({ now: new Date('2026-10-28T10:00:00Z') });
  try {
    await renderApp('/vision');
    await fireEvent.press(screen.getByRole('button', { name: 'Start round' }));
    for (let found = 0; found < 3; found += 1) {
      const prompt = screen.getByText(/^[a-h][1-8]$/);
      await fireEvent.press(screen.getByTestId(`vision-${prompt.props.children}`));
    }
    expect(screen.getByText('3 found')).toBeOnTheScreen();
    await act(async () => {
      jest.advanceTimersByTime(31_000);
    });
    expect(screen.getByText('3 squares found.')).toBeOnTheScreen();
    expect(useProgressStore.getState().visionScores.w).toEqual([3]);
  } finally {
    await act(async () => {
      cleanup();
    });
    jest.useRealTimers();
  }
});

it('shows theme strengths and weaknesses on Progress', async () => {
  const forks = puzzles.filter((puzzle) => puzzle.themes.join() === 'fork').slice(0, 5);
  const pins = puzzles.filter((puzzle) => puzzle.themes.join() === 'pin').slice(0, 5);
  const now = new Date();
  const attempts = [...forks, ...pins].map((puzzle, index) => ({
    id: `seed-${index}`,
    puzzleId: puzzle.id,
    independent: forks.includes(puzzle) || index === 5,
    dateKey: dateKey(now),
    completedAt: now.toISOString(),
  }));
  useProgressStore.setState({ attempts });
  await renderApp('/progress');
  expect(
    screen.getByLabelText(/^Forks: 100% solved without help in 5 puzzles, a strength$/),
  ).toBeOnTheScreen();
  expect(
    screen.getByLabelText(/^Pins: 20% solved without help in 5 puzzles, needs practice$/),
  ).toBeOnTheScreen();
});

describe('daily challenge', () => {
  async function solveCurrentPuzzle(label: 'Next puzzle' | 'See results') {
    const session = useProgressStore.getState().currentSession!;
    const puzzle = puzzleById[session.puzzleIds[session.index]];
    for (let ply = 0; ply < puzzle.moves.length; ply += 2) await move(puzzle.moves[ply]);
    await fireEvent.press(screen.getByRole('button', { name: label }));
  }

  it('plays a challenge with one hard pick, then scores and saves the run', async () => {
    const app = await renderApp();
    await fireEvent.press(screen.getByRole('button', { name: 'Open daily challenge' }));
    expect(app.getPathname()).toBe('/daily-route');
    await fireEvent.press(screen.getByRole('button', { name: 'Start challenge' }));
    expect(app.getPathname()).toBe('/workout');
    expect(screen.getByText(/^Puzzle 1 of 5/)).toBeOnTheScreen();
    const planned = useProgressStore.getState().currentSession!;

    await solveCurrentPuzzle('Next puzzle');
    expect(screen.getByText('Pick your next puzzle.')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Choose a hard puzzle' }));
    expect(screen.getByText(/· Hard/)).toBeOnTheScreen();
    expect(useProgressStore.getState().currentSession!.puzzleIds[1]).toBe(
      planned.route!.steepIds[0],
    );
    await solveCurrentPuzzle('Next puzzle');
    await solveCurrentPuzzle('Next puzzle');
    await fireEvent.press(screen.getByRole('button', { name: 'Choose a normal puzzle' }));
    await solveCurrentPuzzle('Next puzzle');
    await solveCurrentPuzzle('See results');

    expect(app.getPathname()).toBe('/result');
    // Four normal puzzles at 2 points and one hard puzzle at 4.
    expect(screen.getByText('12 points')).toBeOnTheScreen();
    const state = useProgressStore.getState();
    expect(state.routeRuns).toEqual([{ dateKey: dateKey(), score: 12, steepTaken: 1, level: 1 }]);
    expect(state.attempts).toHaveLength(5);
    expect(state.completions.at(-1)?.mode).toBe('route');

    await fireEvent.press(screen.getByRole('button', { name: 'Done' }));
    expect(screen.getByText('12 points today')).toBeOnTheScreen();
    expect(screen.getByLabelText('Practice streak: 1 day')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Start puzzles' })).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: "See today's challenge" }));
    expect(screen.queryByRole('button', { name: 'Start challenge' })).not.toBeOnTheScreen();
    expect(useProgressStore.getState().startRoute()).toBe(false);
  });

  it('gives nothing for a hard puzzle solved with help', async () => {
    useProgressStore.getState().startRoute();
    await renderApp('/workout');
    await solveCurrentPuzzle('Next puzzle');
    await fireEvent.press(screen.getByRole('button', { name: 'Choose a hard puzzle' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Hint' }));
    await solveCurrentPuzzle('Next puzzle');
    await solveCurrentPuzzle('Next puzzle');
    await fireEvent.press(screen.getByRole('button', { name: 'Choose a normal puzzle' }));
    await solveCurrentPuzzle('Next puzzle');
    await solveCurrentPuzzle('See results');
    expect(screen.getByText('8 points')).toBeOnTheScreen();
  });

  it('resumes a saved challenge at a pick after storage reload', async () => {
    useProgressStore.getState().startRoute();
    await renderApp('/workout');
    await solveCurrentPuzzle('Next puzzle');
    await flushProgressWrites();
    const raw = await AsyncStorage.getItem(PROGRESS_KEY);
    await act(async () => {
      useProgressStore.setState(emptyProgress());
      await flushProgressWrites();
      await AsyncStorage.setItem(PROGRESS_KEY, raw!);
      await useProgressStore.persist.rehydrate();
    });
    expect(useProgressStore.getState().currentSession?.route?.choosing).toBe(true);
    expect(useProgressStore.getState().storageIssue).toBe(false);
    expect(screen.getByRole('button', { name: 'Choose a normal puzzle' })).toBeOnTheScreen();
  });

  it('asks a new player for a level before the first challenge', async () => {
    useProgressStore.setState({ level: null });
    const app = await renderApp('/daily-route');
    await fireEvent.press(screen.getByRole('button', { name: 'Start challenge' }));
    expect(app.getPathname()).toBe('/level');
    await fireEvent.press(screen.getByRole('button', { name: /^Medium:/ }));
    expect(app.getPathname()).toBe('/workout');
    const session = useProgressStore.getState().currentSession!;
    expect(session.mode).toBe('route');
    expect(session.puzzleIds.every((id) => puzzleById[id].level === 3)).toBe(true);
  });

  it('asks the player to finish another round first', async () => {
    useProgressStore.getState().startPractice();
    const app = await renderApp('/daily-route');
    expect(screen.getByText(/Finish your current puzzles first/)).toBeOnTheScreen();
    expect(useProgressStore.getState().startRoute()).toBe(false);
    await fireEvent.press(screen.getByRole('button', { name: 'Resume puzzles' }));
    expect(app.getPathname()).toBe('/workout');
    expect(useProgressStore.getState().currentSession?.mode).toBe('daily');
  });
});

describe('settings', () => {
  it('opens from Home and saves appearance, pieces and haptics', async () => {
    const app = await renderApp();
    await fireEvent.press(screen.getByRole('button', { name: 'Settings' }));
    expect(app.getPathname()).toBe('/settings');
    await fireEvent.press(screen.getByRole('button', { name: 'Dark' }));
    expect(useProgressStore.getState().settings.appearance).toBe('dark');
    await fireEvent.press(screen.getByRole('button', { name: 'Modern pieces by philatype' }));
    expect(useProgressStore.getState().settings.pieceSet).toBe('modern');
    await fireEvent(screen.getByLabelText('Haptic feedback'), 'valueChange', false);
    expect(useProgressStore.getState().settings.haptics).toBe(false);
    await flushProgressWrites();
    const saved = JSON.parse((await AsyncStorage.getItem(PROGRESS_KEY))!);
    await fireEvent(screen.getByLabelText('Sound effects'), 'valueChange', false);
    await flushProgressWrites();
    const savedAgain = JSON.parse((await AsyncStorage.getItem(PROGRESS_KEY))!);
    expect(saved.state.settings.haptics).toBe(false);
    expect(savedAgain.state.settings).toEqual({
      appearance: 'dark',
      haptics: false,
      sounds: false,
      pieceSet: 'modern',
      reminder: { enabled: false, hour: 19, minute: 0 },
      coach: false,
    });
  });

  it('applies the chosen appearance to the theme', async () => {
    useProgressStore.setState({
      settings: { ...useProgressStore.getState().settings, appearance: 'dark' },
    });
    const dark = await renderHook(() => useColorSchemeName());
    expect(dark.result.current).toBe('dark');
    await act(async () => {
      useProgressStore.setState({
        settings: { ...useProgressStore.getState().settings, appearance: 'light' },
      });
    });
    expect(dark.result.current).toBe('light');
  });
});

it('sends a new player straight to the first Learn lesson', async () => {
  useProgressStore.setState({ level: null });
  const app = await renderApp();
  await fireEvent.press(screen.getByRole('button', { name: 'Get started' }));
  await fireEvent.press(screen.getByRole('button', { name: "I'm new to chess" }));
  expect(app.getPathname()).toBe('/course/goal-of-chess');
  expect(useProgressStore.getState().level).toBe(1);
  expect(screen.getByText(/Chess is a game for two players/)).toBeOnTheScreen();
});

it('plays a Learn lesson to stars and unlocks the next one', async () => {
  const app = await renderApp('/learn');
  expect(screen.getByRole('button', { name: 'Squares and their names, locked' })).toBeDisabled();
  await fireEvent.press(screen.getByRole('button', { name: 'Start lesson: The goal of chess' }));
  expect(app.getPathname()).toBe('/course/goal-of-chess');
  const answers = ['White', 'Checkmate the king', 'Eight'];
  await fireEvent.press(screen.getByRole('button', { name: 'Continue' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Black' }));
  await fireEvent.press(screen.getByRole('button', { name: answers[0] }));
  expect(screen.getByText('White always moves first.')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Continue' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Continue' }));
  await fireEvent.press(screen.getByTestId('square-g8'));
  await fireEvent.press(screen.getByRole('button', { name: 'Continue' }));
  await fireEvent.press(screen.getByRole('button', { name: answers[1] }));
  await fireEvent.press(screen.getByRole('button', { name: 'Continue' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Continue' }));
  for (const file of 'abcdefgh') await fireEvent.press(screen.getByTestId(`square-${file}2`));
  await fireEvent.press(screen.getByRole('button', { name: 'Continue' }));
  await fireEvent.press(screen.getByRole('button', { name: answers[2] }));
  await fireEvent.press(screen.getByRole('button', { name: 'Continue' }));
  await move('e2e4');
  await fireEvent.press(screen.getByRole('button', { name: 'Finish' }));
  expect(screen.getByText('Well done!')).toBeOnTheScreen();
  expect(screen.getByLabelText('2 of 3 stars')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Done' }));
  expect(app.getPathname()).toBe('/learn');
  expect(screen.getByRole('button', { name: 'The goal of chess, 2 of 3 stars' })).toBeOnTheScreen();
  await fireEvent.press(
    screen.getByRole('button', { name: 'Start lesson: Squares and their names' }),
  );
  expect(app.getPathname()).toBe('/course/square-names');
});

it('starts a Learn lesson over from step 1 after leaving it, keeping finished slips', async () => {
  const app = await renderApp('/learn');
  await fireEvent.press(screen.getByRole('button', { name: 'Start lesson: The goal of chess' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Continue' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Black' }));
  await fireEvent.press(screen.getByRole('button', { name: 'White' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Continue' }));
  expect(useProgressStore.getState().courseProgress.current).toMatchObject({ step: 2, slips: 1 });
  await act(() => router.back());
  expect(app.getPathname()).toBe('/learn');
  expect(useProgressStore.getState().courseProgress.current).toMatchObject({
    lessonId: 'goal-of-chess',
    step: 0,
    slips: 1,
  });
  await fireEvent.press(screen.getByRole('button', { name: 'Start lesson: The goal of chess' }));
  expect(screen.getByText(/Chess is a game for two players/)).toBeOnTheScreen();
});

it('checks taps on a Learn board and counts a finished lesson toward the streak', async () => {
  useProgressStore.getState().startCourse('goal-of-chess');
  const steps = courseLessonById['goal-of-chess'].lesson.steps.length;
  for (let step = 0; step < steps; step++) useProgressStore.getState().finishCourseStep(0);
  useProgressStore.getState().closeCourse();
  await renderApp('/learn');
  await fireEvent.press(
    screen.getByRole('button', { name: 'Start lesson: Squares and their names' }),
  );
  await fireEvent.press(screen.getByRole('button', { name: 'Continue' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Continue' }));
  await fireEvent.press(screen.getByTestId('square-d5'));
  expect(screen.getByText('That is d5.')).toBeOnTheScreen();
  await fireEvent.press(screen.getByTestId('square-e4'));
  expect(screen.getByText('File e, rank 4.')).toBeOnTheScreen();
  await act(() => router.back());
  await fireEvent.press(screen.getByRole('button', { name: /^Home, tab/ }));
  expect(screen.getByLabelText('Practice streak: 1 day')).toBeOnTheScreen();
});

/** Marks every lesson before `lessonId` finished and opens it at `step`. */
function openCourseAt(lessonId: string, step: number) {
  const now = new Date();
  const before = courseLessons.slice(0, courseLessonById[lessonId].index);
  useProgressStore.setState({
    courseProgress: {
      results: before.map((entry) => ({
        id: entry.lesson.id,
        lessonId: entry.lesson.id,
        stars: 3 as const,
        dateKey: dateKey(now),
        completedAt: now.toISOString(),
      })),
      current: { lessonId, step, slips: 0 },
    },
  });
}
// Router tests run on fake timers; replies wait on a zero-length timer when motion is off.
const replyPause = () =>
  act(() => {
    jest.advanceTimersByTime(1);
  });

it('plays a Learn line with a scripted reply, counting a hint as a mistake', async () => {
  openCourseAt('forks', 1);
  await renderApp('/course/forks');
  await fireEvent.press(screen.getByRole('button', { name: 'Hint' }));
  expect(screen.getByText('Find a knight check that also hits a8.')).toBeOnTheScreen();
  await move('b5c7');
  await replyPause();
  await move('c7a8');
  expect(screen.getByText('The king had to move, so the rook fell.')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Continue' }));
  expect(useProgressStore.getState().courseProgress.current).toMatchObject({ step: 2, slips: 1 });
});

it('solves the bundled puzzles inside a Learn lesson', async () => {
  openCourseAt('queen-mates-close', 2);
  await renderApp('/course/queen-mates-close');
  const step = courseLessonById['queen-mates-close'].lesson.steps[2];
  if (step.kind !== 'puzzles') throw new Error('Expected a puzzle step');
  const list = coursePuzzles(step, 0);
  for (const [index, puzzle] of list.entries()) {
    expect(screen.getByText(`Puzzle ${index + 1} of ${list.length}`)).toBeOnTheScreen();
    for (let ply = 0; ply < puzzle.moves.length; ply += 2) {
      await move(puzzle.moves[ply]);
      await replyPause();
    }
    if (index < list.length - 1)
      await fireEvent.press(screen.getByRole('button', { name: 'Next puzzle' }));
  }
  await fireEvent.press(screen.getByRole('button', { name: 'Finish' }));
  expect(screen.getByText('Perfect!')).toBeOnTheScreen();
});

describe('daily reminder', () => {
  const notifications = jest.mocked(Notifications);
  // Lets the permission checks and the booking, all promises, finish.
  const flush = () =>
    act(async () => {
      for (let tick = 0; tick < 50; tick += 1) await Promise.resolve();
    });
  const booked = () =>
    notifications.scheduleNotificationAsync.mock.calls.map(
      ([request]) => (request.trigger as { date: Date }).date,
    );
  beforeEach(() => jest.clearAllMocks());
  afterEach(() => notifications.getPermissionsAsync.mockResolvedValue({ granted: false } as never));

  it('turns on from Settings, books the coming week and moves it to a new time', async () => {
    notifications.getPermissionsAsync
      .mockResolvedValueOnce({ granted: false } as never)
      .mockResolvedValue({ granted: true } as never);
    await renderApp('/settings');
    expect(screen.getByText("A nudge on days you haven't played.")).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: /^Reminder time/ })).toBeNull();
    await fireEvent(screen.getByLabelText('Daily reminder'), 'valueChange', true);
    await flush();
    expect(notifications.requestPermissionsAsync).toHaveBeenCalledTimes(1);
    expect(
      screen.getByText("We'll remind you at 7:00 PM on days you haven't played."),
    ).toBeOnTheScreen();
    expect(useProgressStore.getState().settings.reminder).toEqual({
      enabled: true,
      hour: 19,
      minute: 0,
    });
    expect(booked()).toEqual(reminderTimes({ hour: 19, minute: 0 }, new Date(), false));

    await fireEvent.press(screen.getByRole('button', { name: 'Reminder time: 7:00 PM' }));
    const picker = jest.mocked(DateTimePickerAndroid.open).mock.calls[0][0];
    expect(picker).toEqual(
      expect.objectContaining({ mode: 'time', value: new Date(2000, 0, 1, 19, 0) }),
    );
    notifications.scheduleNotificationAsync.mockClear();
    await act(() => picker.onValueChange!({} as never, new Date(2000, 0, 1, 7, 30)));
    await flush();
    expect(
      screen.getByText("We'll remind you at 7:30 AM on days you haven't played."),
    ).toBeOnTheScreen();
    expect(booked()).toEqual(reminderTimes({ hour: 7, minute: 30 }, new Date(), false));

    notifications.scheduleNotificationAsync.mockClear();
    await fireEvent(screen.getByLabelText('Daily reminder'), 'valueChange', false);
    await flush();
    expect(useProgressStore.getState().settings.reminder.enabled).toBe(false);
    expect(notifications.cancelAllScheduledNotificationsAsync).toHaveBeenCalled();
    expect(booked()).toEqual([]);
  });

  it("drops today's reminder once today is practised", async () => {
    notifications.getPermissionsAsync.mockResolvedValue({ granted: true } as never);
    useProgressStore.setState({
      settings: {
        ...useProgressStore.getState().settings,
        reminder: { enabled: true, hour: 23, minute: 59 },
      },
    });
    await renderApp();
    await flush();
    expect(booked()).toEqual(reminderTimes({ hour: 23, minute: 59 }, new Date(), false));
    notifications.scheduleNotificationAsync.mockClear();
    await act(() =>
      useProgressStore.setState({
        positionWins: [
          {
            id: 'position-test',
            positionId: 'queen-against-pawns',
            dateKey: dateKey(),
            finishedAt: new Date().toISOString(),
          },
        ],
      }),
    );
    await flush();
    expect(booked()).toEqual(reminderTimes({ hour: 23, minute: 59 }, new Date(), true));
    expect(booked().map((time) => dateKey(time))).not.toContain(dateKey());
  });

  it('turns the switch back off when notifications are not allowed', async () => {
    const openSettings = jest.spyOn(Linking, 'openSettings').mockResolvedValue();
    notifications.requestPermissionsAsync.mockResolvedValueOnce({ granted: false } as never);
    await renderApp('/settings');
    await fireEvent(screen.getByLabelText('Daily reminder'), 'valueChange', true);
    await flush();
    expect(screen.getByLabelText('Daily reminder')).toHaveProp('value', false);
    expect(screen.getByText('Notifications are off for ChessPal.')).toBeOnTheScreen();
    expect(useProgressStore.getState().settings.reminder.enabled).toBe(false);
    expect(booked()).toEqual([]);
    await fireEvent.press(screen.getByRole('button', { name: 'Open phone settings' }));
    expect(openSettings).toHaveBeenCalled();
    openSettings.mockRestore();
  });
});

describe('puzzle rating', () => {
  async function solveCurrent(wrongFirst = false) {
    const session = useProgressStore.getState().currentSession!;
    const puzzle = puzzleById[session.puzzleIds[session.index]];
    if (wrongFirst)
      await act(() =>
        useProgressStore.setState({ currentSession: { ...session, mistakes: 1, usedHelp: true } }),
      );
    for (let ply = 0; ply < puzzle.moves.length; ply += 2) await move(puzzle.moves[ply]);
    return puzzle;
  }

  it('moves after each first try, shows the change and sums it on Results', async () => {
    await renderApp();
    await fireEvent.press(screen.getByRole('button', { name: 'Start puzzles' }));
    await solveCurrent();
    const gained = useProgressStore.getState().attempts[0].ratingChange!;
    expect(gained).toBeGreaterThan(0);
    expect(screen.getByLabelText(`Rating +${gained}`)).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Next puzzle' }));
    await solveCurrent(true);
    const lost = useProgressStore.getState().attempts[1].ratingChange!;
    expect(lost).toBeLessThan(0);
    expect(screen.getByLabelText(`Rating −${-lost}`)).toBeOnTheScreen();
    expect(useProgressStore.getState().rating).toMatchObject({
      value: 550 + gained + lost,
      best: 550 + gained,
      rated: 2,
    });
  });

  it('leaves the rating alone on a puzzle seen before', async () => {
    const puzzle = Object.values(puzzleById)[0];
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    useProgressStore.setState({
      attempts: [
        {
          id: 'seen',
          puzzleId: puzzle.id,
          independent: false,
          dateKey: dateKey(yesterday),
          completedAt: yesterday.toISOString(),
        },
      ],
    });
    await renderApp();
    await fireEvent.press(screen.getByRole('button', { name: 'Review 1 puzzle' }));
    await solveCurrent();
    expect(useProgressStore.getState().attempts.at(-1)?.ratingChange).toBeUndefined();
    expect(useProgressStore.getState().rating).toEqual(startingRating(1));
    expect(screen.queryByLabelText(/^Rating /)).not.toBeOnTheScreen();
  });

  it('raises the level when the rating crosses into the next band', async () => {
    useProgressStore.setState({ rating: { value: 695, best: 695, rated: 0 } });
    await renderApp();
    await fireEvent.press(screen.getByRole('button', { name: 'Start puzzles' }));
    const session = useProgressStore.getState().currentSession!;
    await act(() =>
      useProgressStore.setState({
        currentSession: { ...session, puzzleIds: [session.puzzleIds[0]] },
      }),
    );
    await solveCurrent();
    expect(useProgressStore.getState().level).toBe(2);
    await fireEvent.press(screen.getByRole('button', { name: 'See results' }));
    expect(screen.getByText('Puzzle rating')).toBeOnTheScreen();
    expect(screen.getByText('You moved up to Easy.')).toBeOnTheScreen();
  });

  it('starts the rating again when the player picks a different level', async () => {
    useProgressStore.getState().setLevel(4);
    expect(useProgressStore.getState().rating).toEqual({ value: 1450, best: 1450, rated: 0 });
    useProgressStore.setState({ rating: { value: 1500, best: 1520, rated: 40 } });
    useProgressStore.getState().setLevel(4);
    expect(useProgressStore.getState().rating).toEqual({ value: 1500, best: 1520, rated: 40 });
    useProgressStore.getState().setLevel(1);
    expect(useProgressStore.getState().rating).toEqual({ value: 550, best: 1520, rated: 0 });
  });
});

it('celebrates the streak once a day after the first finished round', async () => {
  useProgressStore.setState({ streakShownOn: null });
  const app = await renderApp();
  expect(screen.getByLabelText('Practice streak: 0 days')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Start puzzles' }));
  for (let index = 0; index < 5; index += 1) {
    const session = useProgressStore.getState().currentSession!;
    const puzzle = puzzleById[session.puzzleIds[index]];
    for (let ply = 0; ply < puzzle.moves.length; ply += 2) await move(puzzle.moves[ply]);
    await fireEvent.press(
      screen.getByRole('button', { name: index === 4 ? 'See results' : 'Next puzzle' }),
    );
  }
  expect(app.getPathname()).toBe('/streak');
  expect(screen.getByLabelText('1 day streak')).toBeOnTheScreen();
  expect(
    screen.getByText('You started a streak. Play tomorrow to keep it going.'),
  ).toBeOnTheScreen();
  expect(useProgressStore.getState().streakShownOn).toBe(dateKey());
  await fireEvent.press(screen.getByRole('button', { name: 'Continue' }));
  expect(app.getPathname()).toBe('/result');
  await fireEvent.press(screen.getByRole('button', { name: 'More puzzles' }));
  for (let index = 0; index < 5; index += 1) {
    const session = useProgressStore.getState().currentSession!;
    const puzzle = puzzleById[session.puzzleIds[index]];
    for (let ply = 0; ply < puzzle.moves.length; ply += 2) await move(puzzle.moves[ply]);
    await fireEvent.press(
      screen.getByRole('button', { name: index === 4 ? 'See results' : 'Next puzzle' }),
    );
  }
  expect(app.getPathname()).toBe('/result');
});

it('opens the streak screen from the streak pill on Home without marking a celebration', async () => {
  useProgressStore.setState({ streakShownOn: null });
  const app = await renderApp();
  await fireEvent.press(screen.getByRole('button', { name: 'Practice streak: 0 days' }));
  expect(app.getPathname()).toBe('/streak');
  expect(screen.getByLabelText('0 day streak')).toBeOnTheScreen();
  expect(screen.getByText('Finish a puzzle round or a lesson to start one.')).toBeOnTheScreen();
  expect(useProgressStore.getState().streakShownOn).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Continue' }));
  expect(app.getPathname()).toBe('/');
});

describe('milestones', () => {
  const now = new Date();
  function solvedBefore(count: number) {
    return puzzles.slice(-count).map((puzzle, index) => ({
      id: `earlier-${index}`,
      puzzleId: puzzle.id,
      independent: true,
      dateKey: '2026-01-05',
      completedAt: '2026-01-05T10:00:00Z',
    }));
  }
  function allBut(milestoneId: string, tier: number) {
    return allMilestones().filter((item) => item.milestoneId !== milestoneId || item.tier !== tier);
  }
  async function solveRound() {
    await fireEvent.press(screen.getByRole('button', { name: 'Start puzzles' }));
    for (let index = 0; index < 5; index += 1) {
      const session = useProgressStore.getState().currentSession!;
      const puzzle = puzzleById[session.puzzleIds[index]];
      for (let ply = 0; ply < puzzle.moves.length; ply += 2) await move(puzzle.moves[ply]);
      await fireEvent.press(
        screen.getByRole('button', { name: index === 4 ? 'See results' : 'Next puzzle' }),
      );
    }
  }

  it('celebrates the milestone a round earns, then returns to the results', async () => {
    useProgressStore.setState({
      attempts: solvedBefore(9),
      earnedMilestones: allBut('puzzles-solved', 1),
    });
    const app = await renderApp();
    await solveRound();
    expect(app.getPathname()).toBe('/new-milestone');
    expect(screen.getByText('New milestone!')).toBeOnTheScreen();
    expect(
      screen.getByLabelText('Puzzle solver · 1 of 6. Solve 10 puzzles without help'),
    ).toBeOnTheScreen();
    expect(useProgressStore.getState().earnedMilestones).toHaveLength(40);
    await fireEvent.press(screen.getByRole('button', { name: 'Continue' }));
    expect(app.getPathname()).toBe('/result');
  });

  it('shows the streak screen first, then the new milestones', async () => {
    // Two earlier days of practice: today's round makes a 3-day streak and the 10th solve.
    const earlierDays = [2, 1].map((daysAgo) =>
      dateKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - daysAgo)),
    );
    useProgressStore.setState({
      streakShownOn: null,
      attempts: solvedBefore(9),
      completions: earlierDays.map((day) => ({
        id: day,
        dateKey: day,
        total: 5,
        independent: 5,
        mode: 'daily' as const,
      })),
      earnedMilestones: allBut('puzzles-solved', 1).filter(
        (item) => item.milestoneId !== 'streak' || item.tier !== 1,
      ),
    });
    const app = await renderApp();
    await solveRound();
    expect(app.getPathname()).toBe('/streak');
    expect(screen.getByLabelText('3 day streak')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Continue' }));
    expect(app.getPathname()).toBe('/new-milestone');
    expect(screen.getByText('New milestones!')).toBeOnTheScreen();
    expect(screen.getByText('Puzzle solver · 1 of 6')).toBeOnTheScreen();
    expect(screen.getByText('Streak · 1 of 6')).toBeOnTheScreen();
    expect(screen.getByText('Practice 3 days in a row')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Continue' }));
    expect(app.getPathname()).toBe('/result');
  });

  it('quietly saves milestones already reached when the app opens', async () => {
    useProgressStore.setState({ attempts: solvedBefore(12), earnedMilestones: [] });
    const app = await renderApp();
    expect(app.getPathname()).toBe('/');
    expect(useProgressStore.getState().earnedMilestones).toEqual([
      { milestoneId: 'puzzles-solved', tier: 1, dateKey: dateKey(now) },
    ]);
  });

  it('lists every milestone from Progress, earned first, with the next goal', async () => {
    useProgressStore.setState({
      attempts: solvedBefore(12),
      sprintBests: { '3m': 31 },
      earnedMilestones: [
        { milestoneId: 'puzzles-solved', tier: 1, dateKey: dateKey(now) },
        ...[1, 2, 3].map((tier) => ({
          milestoneId: 'sprint' as const,
          tier,
          dateKey: dateKey(now),
        })),
      ],
    });
    const app = await renderApp('/progress');
    await fireEvent.press(screen.getByRole('button', { name: 'Milestones' }));
    expect(app.getPathname()).toBe('/milestones');
    expect(screen.getByText('Earned 4 of 40.')).toBeOnTheScreen();
    expect(
      screen.getByLabelText('Puzzle solver, 1 of 6. Solve 50 puzzles without help, 12 / 50'),
    ).toBeOnTheScreen();
    expect(screen.getByLabelText('Puzzle sprint, 3 of 3. All done')).toBeOnTheScreen();
    expect(
      screen.getByLabelText('Puzzle rating, 0 of 4. Reach a puzzle rating of 700'),
    ).toBeOnTheScreen();
    const labels = screen
      .getAllByLabelText(/ of \d+\./)
      .map((element) => String(element.props.accessibilityLabel).split(',')[0]);
    expect(labels.slice(0, 2)).toEqual(['Puzzle solver', 'Puzzle sprint']);
  });
});

describe('play the computer', () => {
  function finishSectionOne() {
    const now = new Date();
    const firstSection = courseLessons[0].section.id;
    useProgressStore.setState({
      courseProgress: {
        current: null,
        results: courseLessons
          .filter((entry) => entry.section.id === firstSection)
          .map((entry) => ({
            id: entry.lesson.id,
            lessonId: entry.lesson.id,
            stars: 3 as const,
            dateKey: dateKey(now),
            completedAt: now.toISOString(),
          })),
      },
    });
  }

  it('starts a game from the Play tab, replies, undoes and records a resignation', async () => {
    const app = await renderApp();
    await fireEvent.press(screen.getByRole('button', { name: /^Play, tab/ }));
    expect(app.getPathname()).toBe('/play');
    expect(screen.getByText('No games yet at this strength.')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Computer strength: Easy' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Start game' }));
    expect(app.getPathname()).toBe('/game');
    expect(screen.getByText('Easy computer · you play White')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Undo' })).toBeDisabled();
    await move('e2e4');
    expect(screen.getByText('Thinking…')).toBeOnTheScreen();
    await replyPause();
    expect(screen.getByText('Your move.')).toBeOnTheScreen();
    expect(screen.getByTestId('square-e4')).toHaveProp('accessibilityLabel', 'e4, white pawn');
    await fireEvent.press(screen.getByRole('button', { name: 'Undo' }));
    expect(screen.getByTestId('square-e2')).toHaveProp('accessibilityLabel', 'e2, white pawn');
    expect(screen.getByRole('button', { name: 'Undo' })).toBeDisabled();
    await move('d2d4');
    await replyPause();
    await fireEvent.press(screen.getByRole('button', { name: 'Resign' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Keep playing' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Resign' }));
    expect(screen.getByText('Resign this game?')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Resign' }));
    expect(screen.getByText('You lost')).toBeOnTheScreen();
    expect(screen.getByText('You resigned.')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Review game' }));
    expect(screen.getByText('Looking over your game…')).toBeOnTheScreen();
    await replyPause();
    expect(screen.getByText('No big mistakes found. Nice game.')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Back to result' }));
    expect(screen.getByText('You lost')).toBeOnTheScreen();
    expect(useProgressStore.getState().gameResults).toEqual([
      expect.objectContaining({ strength: 2, outcome: 'loss', reason: 'resigned', undos: 1 }),
    ]);
    await fireEvent.press(screen.getByRole('button', { name: 'Done' }));
    expect(app.getPathname()).toBe('/play');
    expect(screen.getByText('0 wins · 1 loss · 0 draws')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: /^Progress, tab/ }));
    expect(screen.getByLabelText('Losses: 1')).toBeOnTheScreen();
  });

  it('lets the computer open when the player takes Black', async () => {
    await renderApp('/game?strength=1&color=b');
    expect(screen.getByText('Beginner computer · you play Black')).toBeOnTheScreen();
    expect(screen.getByText('Thinking…')).toBeOnTheScreen();
    await replyPause();
    expect(screen.getByText('Your move.')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Undo' })).toBeDisabled();
  });

  it('asks before leaving a game in progress and saves nothing', async () => {
    const alert = jest.spyOn(Alert, 'alert');
    const app = await renderApp('/play');
    await fireEvent.press(screen.getByRole('button', { name: 'Start game' }));
    await act(() => router.back());
    expect(alert).not.toHaveBeenCalled();
    expect(app.getPathname()).toBe('/play');
    await fireEvent.press(screen.getByRole('button', { name: 'Start game' }));
    await move('d2d4');
    await replyPause();
    await act(() => router.back());
    expect(alert).toHaveBeenCalledWith('Leave this game?', "It won't be saved.", expect.any(Array));
    expect(app.getPathname()).toBe('/game');
    const leave = alert.mock.calls[0][2]!.find((button) => button.text === 'Leave');
    await act(() => leave!.onPress!());
    expect(app.getPathname()).toBe('/play');
    expect(useProgressStore.getState().gameResults).toEqual([]);
    alert.mockRestore();
  });

  it('shows Play on Home once the first Learn section is finished', async () => {
    const app = await renderApp();
    expect(screen.queryByText('Play the computer')).toBeNull();
    await act(() => finishSectionOne());
    await fireEvent.press(screen.getByRole('button', { name: 'Play the computer' }));
    expect(app.getPathname()).toBe('/play');
  });
});

describe('coach', () => {
  function turnCoachOn() {
    const { settings } = useProgressStore.getState();
    useProgressStore.setState({ settings: { ...settings, coach: true } });
  }

  it('warns before a move that allows checkmate and takes it back', async () => {
    turnCoachOn();
    const reply = jest
      .spyOn(engine, 'computerMove')
      .mockReturnValueOnce('e7e5')
      .mockReturnValueOnce('d8h4');
    try {
      await renderApp('/game?strength=1&color=w');
      await move('f2f3');
      await replyPause();
      await move('g2g4');
      expect(screen.getByText('Coach')).toBeOnTheScreen();
      expect(screen.getByText('This lets the computer checkmate you.')).toBeOnTheScreen();
      await replyPause();
      expect(reply).toHaveBeenCalledTimes(1);
      await fireEvent.press(screen.getByRole('button', { name: 'Take back' }));
      expect(screen.getByText('Your move.')).toBeOnTheScreen();
      expect(screen.getByTestId('square-g2')).toHaveProp('accessibilityLabel', 'g2, white pawn');
      // A move that allows mate is warned about every time.
      await move('g2g4');
      expect(screen.getByText('This lets the computer checkmate you.')).toBeOnTheScreen();
      await fireEvent.press(screen.getByRole('button', { name: 'Play on' }));
      await replyPause();
      expect(screen.getByText('You lost')).toBeOnTheScreen();
      expect(useProgressStore.getState().gameResults).toEqual([
        expect.objectContaining({ outcome: 'loss', reason: 'checkmate', undos: 0 }),
      ]);
    } finally {
      reply.mockRestore();
    }
  });

  it('lets the player play on after a warning about a free piece', async () => {
    turnCoachOn();
    const reply = jest
      .spyOn(engine, 'computerMove')
      .mockReturnValueOnce('d7d6')
      .mockReturnValueOnce('c8g4');
    try {
      await renderApp('/game?strength=1&color=w');
      await move('e2e4');
      await replyPause();
      await move('d1g4');
      expect(screen.getByText('Your queen on g4 can be taken for free.')).toBeOnTheScreen();
      await fireEvent.press(screen.getByRole('button', { name: 'Play on' }));
      expect(screen.queryByText('Coach')).toBeNull();
      await replyPause();
      expect(screen.getByText('Your move.')).toBeOnTheScreen();
      expect(screen.getByTestId('square-g4')).toHaveProp('accessibilityLabel', 'g4, black bishop');
    } finally {
      reply.mockRestore();
    }
  });

  it('stays quiet when switched off on the Play tab', async () => {
    turnCoachOn();
    const reply = jest.spyOn(engine, 'computerMove').mockReturnValueOnce('d7d6');
    try {
      await renderApp('/play');
      const coachSwitch = screen.getByRole('switch', { name: 'Coach' });
      expect(coachSwitch).toHaveProp('value', true);
      await fireEvent(coachSwitch, 'valueChange', false);
      expect(useProgressStore.getState().settings.coach).toBe(false);
      await fireEvent.press(screen.getByRole('button', { name: 'Start game' }));
      await move('e2e4');
      await replyPause();
      await move('d1g4');
      expect(screen.queryByText('Coach')).toBeNull();
      expect(screen.getByText('Thinking…')).toBeOnTheScreen();
    } finally {
      reply.mockRestore();
    }
  });
});

describe('finish the win', () => {
  it('opens a won position from the Play tab, resigns it and tries again', async () => {
    const app = await renderApp();
    await fireEvent.press(screen.getByRole('button', { name: /^Play, tab/ }));
    expect(screen.getByText('Win from a winning position')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Finish the win' }));
    expect(app.getPathname()).toBe('/finish-the-win');
    expect(
      screen.getByText("You're winning. Finish it against the strongest computer."),
    ).toBeOnTheScreen();
    expect(screen.getByText('Extra queen')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Queen against pawns' }));
    expect(app.getPathname()).toBe('/game');
    expect(screen.getByText('Finish the win · you play White')).toBeOnTheScreen();
    expect(screen.getByText('Win their pawns, then bring your king up to help.')).toBeOnTheScreen();
    // Check on the back rank: the strongest computer replies from the position, not the start.
    await move('d1d8');
    expect(screen.getByText('Thinking…')).toBeOnTheScreen();
    await replyPause();
    expect(screen.getByText('Your move.')).toBeOnTheScreen();
    expect(screen.getByTestId('square-g7')).toHaveProp('accessibilityLabel', 'g7, black king');
    await fireEvent.press(screen.getByRole('button', { name: 'Resign' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Resign' }));
    expect(screen.getByText('Not yet')).toBeOnTheScreen();
    expect(screen.getByText('You resigned.')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Review game' })).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(screen.getByText('Your move.')).toBeOnTheScreen();
    expect(screen.getByTestId('square-d1')).toHaveProp('accessibilityLabel', 'd1, white queen');
    expect(useProgressStore.getState().positionWins).toEqual([]);
    expect(useProgressStore.getState().gameResults).toEqual([]);
  });

  it('ticks a position finished with checkmate and counts it on the Play tab', async () => {
    // Fixed computer replies let White mate in three: Rb6, Rxh6, Rd8#.
    const reply = jest
      .spyOn(engine, 'computerMove')
      .mockReturnValueOnce('a2a1')
      .mockReturnValueOnce('a1a2');
    try {
      const app = await renderApp('/play');
      await fireEvent.press(screen.getByRole('button', { name: 'Finish the win' }));
      await fireEvent.press(screen.getByRole('button', { name: 'Two rooks against a rook' }));
      await move('b1b6');
      await replyPause();
      await move('b6h6');
      await replyPause();
      await move('d1d8');
      expect(screen.getByText('You won!')).toBeOnTheScreen();
      expect(screen.getByText('Checkmate. Well played.')).toBeOnTheScreen();
      expect(reply).toHaveBeenCalledTimes(2);
      expect(useProgressStore.getState().positionWins).toEqual([
        expect.objectContaining({ positionId: 'two-rooks-against-rook' }),
      ]);
      expect(useProgressStore.getState().gameResults).toEqual([]);
      await fireEvent.press(screen.getByRole('button', { name: 'Done' }));
      expect(app.getPathname()).toBe('/finish-the-win');
      expect(
        screen.getByRole('button', { name: 'Two rooks against a rook, won' }),
      ).toBeOnTheScreen();
      await act(() => router.back());
      expect(app.getPathname()).toBe('/play');
      expect(screen.getByText('1 of 20 won')).toBeOnTheScreen();
    } finally {
      reply.mockRestore();
    }
  });

  it('shows a message for a position that does not exist', async () => {
    await renderApp('/game?position=missing');
    expect(screen.getByText('Position not found.')).toBeOnTheScreen();
  });
});

describe('puzzle sprint', () => {
  afterEach(() => jest.restoreAllMocks());
  const wait = (milliseconds: number) =>
    act(() => {
      jest.advanceTimersByTime(milliseconds);
    });

  async function solve(puzzleId: string) {
    const { fen, moves } = puzzleById[puzzleId];
    for (let ply = 0; ply < moves.length; ply += 2) {
      await move(moves[ply]);
      await replyPause();
    }
    return fen;
  }

  it('starts from the Puzzles tab, scores a solve, takes a life for a miss and saves the best', async () => {
    // A fixed random number makes the sprint pick the first puzzle that fits each time.
    jest.spyOn(Math, 'random').mockReturnValue(0);
    const alert = jest.spyOn(Alert, 'alert');
    const app = await renderApp('/puzzles');
    expect(screen.getByText('1 to 5 minutes, or no timer')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Puzzle sprint' }));
    expect(app.getPathname()).toBe('/sprint');
    expect(screen.getByRole('button', { name: 'Sprint length: 3 min' })).toBeSelected();
    await fireEvent.press(screen.getByRole('button', { name: 'Sprint length: 1 min' }));
    expect(screen.getByRole('button', { name: 'Sprint length: 1 min' })).toBeSelected();
    await fireEvent.press(screen.getByRole('button', { name: 'Start' }));
    expect(screen.getByLabelText('1:00 left, 3 of 3 lives, 0 solved')).toBeOnTheScreen();

    const first = pickPuzzle(0, [], () => 0);
    await solve(first);
    expect(screen.getByText('Solved!')).toBeOnTheScreen();
    expect(screen.getByText('1 solved')).toBeOnTheScreen();
    await wait(400);

    const second = puzzleById[pickPuzzle(1, [first], () => 0)];
    expect(
      screen.getByText(`${readPosition(second.fen).turn === 'w' ? 'White' : 'Black'} to move.`),
    ).toBeOnTheScreen();
    const wrong = legalMoves(second.fen).find(
      (candidate) => !checkPuzzleMove(second, 0, candidate.uci).correct,
    )!;
    await move(wrong.uci);
    expect(screen.getByText('Missed. The arrow shows the right move.')).toBeOnTheScreen();
    expect(screen.getByLabelText(/, 2 of 3 lives, 1 solved$/)).toBeOnTheScreen();

    await act(() => router.back());
    expect(alert).toHaveBeenCalledWith(
      'Leave this sprint?',
      "It won't be saved.",
      expect.any(Array),
    );
    expect(app.getPathname()).toBe('/sprint');

    await wait(60 * 1000);
    expect(screen.getByText("Time's up!")).toBeOnTheScreen();
    expect(screen.getByText('New best!')).toBeOnTheScreen();
    expect(useProgressStore.getState().sprintBests).toEqual({ '1m': 1 });

    await fireEvent.press(screen.getByRole('button', { name: 'See your misses (1)' }));
    expect(screen.getByText('Miss 1 of 1')).toBeOnTheScreen();
    expect(screen.getByText(second.goal)).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Back to result' }));
    expect(screen.getByText("Time's up!")).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('button', { name: 'Done' }));
    expect(app.getPathname()).toBe('/puzzles');
    expect(screen.getByText('Best: 1 · 1 min')).toBeOnTheScreen();
    // The Start card opens on the length picked last time.
    await fireEvent.press(screen.getByRole('button', { name: 'Puzzle sprint' }));
    expect(screen.getByRole('button', { name: 'Sprint length: 1 min' })).toBeSelected();
    expect(screen.getByText('Best: 1')).toBeOnTheScreen();
  });

  it('runs with no timer until the third miss', async () => {
    jest.spyOn(Math, 'random').mockReturnValue(0);
    await renderApp('/sprint');
    await fireEvent.press(screen.getByRole('button', { name: 'Sprint length: No timer' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Start' }));
    expect(screen.getByLabelText('No timer, 3 of 3 lives, 0 solved')).toBeOnTheScreen();
    await wait(10 * 60 * 1000);
    expect(screen.getByLabelText('No timer, 3 of 3 lives, 0 solved')).toBeOnTheScreen();

    const used: string[] = [];
    for (let miss = 0; miss < 3; miss++) {
      const puzzle = puzzleById[pickPuzzle(used.length, used, () => 0)];
      used.push(puzzle.id);
      const wrong = legalMoves(puzzle.fen).find(
        (candidate) => !checkPuzzleMove(puzzle, 0, candidate.uci).correct,
      )!;
      await move(wrong.uci);
      await wait(1000);
    }
    expect(screen.getByText('Out of lives')).toBeOnTheScreen();
    expect(screen.getByText('Best: 0 · No timer')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'See your misses (3)' })).toBeOnTheScreen();
    expect(useProgressStore.getState().sprintBests).toEqual({ untimed: 0 });
  });
});
