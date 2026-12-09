import { router, useNavigation } from 'expo-router';
import { usePreventRemove } from 'expo-router/react-navigation';
import { useEffect, useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';

import { playMove, positionAfter, readPosition, type Square } from '@/chess';
import { Board } from '@/components/board/board';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { Icon } from '@/components/icon';
import { FadeIn } from '@/components/motion';
import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { SprintMisses } from '@/components/sprint/sprint-misses';
import { Pill } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useHaptics } from '@/hooks/use-haptics';
import { useReplyPause } from '@/hooks/use-reply-pause';
import { useStreakCelebration } from '@/hooks/use-streak-celebration';
import { useProgressStore } from '@/progress/store';
import { CHIME_DELAY_MS, playSound } from '@/sounds/play-sound';
import {
  currentPuzzle,
  DEFAULT_SPRINT_MODE,
  formatClock,
  nextPuzzle,
  playSprintMove,
  remainingMs,
  SPRINT_LIVES,
  type SprintRun,
  startSprint,
  timeUp,
} from '@/sprint/sprint';

/** How long a solved or missed puzzle stays on the board; the clock keeps running. */
const SOLVED_PAUSE_MS = 400;
const MISSED_PAUSE_MS = 1000;
const CLOCK_TICK_MS = 250;
/** The clock turns red for the last seconds. */
const WARNING_MS = 10_000;

function toSquares(move: string): { from: Square; to: Square } {
  return { from: move.slice(0, 2) as Square, to: move.slice(2, 4) as Square };
}

export default function SprintScreen() {
  // Step 2 adds the mode picker; until then every run is 3 minutes.
  const best = useProgressStore((state) => state.sprintBests[DEFAULT_SPRINT_MODE] ?? null);
  const recordSprint = useProgressStore((state) => state.recordSprint);
  const [run, setRun] = useState<SprintRun | null>(null);
  // The best before this run, so the end card can say "New best!".
  const [bestBefore, setBestBefore] = useState(best);
  // The player's last move in a solved or missed puzzle, which the run itself does not keep.
  const [played, setPlayed] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [reviewingMisses, setReviewingMisses] = useState(false);
  const navigation = useNavigation();
  const haptic = useHaptics();
  const running = run !== null && run.phase !== 'over';
  const replying = useReplyPause(
    `${run?.id}:${run?.puzzleIds.length}`,
    run?.ply ?? 0,
    run?.phase === 'solve',
  );

  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => {
      const current = Date.now();
      setNow(current);
      setRun((latest) =>
        latest && latest.deadline !== null && current >= latest.deadline ? timeUp(latest) : latest,
      );
    }, CLOCK_TICK_MS);
    return () => clearInterval(timer);
  }, [running]);

  const phase = run?.phase;
  useEffect(() => {
    if (phase !== 'solved' && phase !== 'missed') return;
    const timer = setTimeout(
      () => {
        setPlayed(null);
        setRun((latest) => (latest && latest.phase === phase ? nextPuzzle(latest) : latest));
      },
      phase === 'solved' ? SOLVED_PAUSE_MS : MISSED_PAUSE_MS,
    );
    return () => clearTimeout(timer);
  }, [phase, run?.puzzleIds.length]);

  useEffect(() => {
    if (phase === 'over' && run) recordSprint(run);
    // Only the end of a run matters here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);
  useStreakCelebration(phase === 'over');

  // A run in progress is never saved, so leaving it asks first.
  usePreventRemove(running, ({ data }) =>
    Alert.alert('Leave this sprint?', "It won't be saved.", [
      { text: 'Stay', style: 'cancel' },
      { text: 'Leave', style: 'destructive', onPress: () => navigation.dispatch(data.action) },
    ]),
  );

  function start() {
    setBestBefore(useProgressStore.getState().sprintBests[DEFAULT_SPRINT_MODE] ?? null);
    setPlayed(null);
    setReviewingMisses(false);
    setNow(Date.now());
    setRun(startSprint(DEFAULT_SPRINT_MODE));
  }

  if (!run)
    return (
      <Screen>
        <Card>
          <ThemedText type="subtitle">3 minutes, 3 lives.</ThemedText>
          <ThemedText themeColor="textSecondary">Puzzles get harder as you go.</ThemedText>
          {best !== null && <ThemedText type="smallBold">Best: {best}</ThemedText>}
          <Button icon="play" label="Start" onPress={start} />
        </Card>
      </Screen>
    );

  if (run.phase === 'over' && reviewingMisses)
    return (
      <Screen>
        <SprintMisses puzzleIds={run.missedIds} onBack={() => setReviewingMisses(false)} />
      </Screen>
    );

  if (run.phase === 'over') {
    const newBest = run.solved > 0 && run.solved > (bestBefore ?? 0);
    return (
      <Screen>
        <FadeIn>
          <Card>
            <ThemedText type="headline" accessibilityRole="header">
              {run.endReason === 'time' ? "Time's up!" : 'Out of lives'}
            </ThemedText>
            <ThemedText type="title">{run.solved} solved</ThemedText>
            {newBest ? (
              <Pill tone="success" icon="trophy" label="New best!" />
            ) : (
              <ThemedText themeColor="textSecondary">Best: {best}</ThemedText>
            )}
            <Button icon="play" label="Play again" onPress={start} />
            {run.missedIds.length > 0 && (
              <Button
                variant="secondary"
                icon="eye"
                label={`See your misses (${run.missedIds.length})`}
                onPress={() => setReviewingMisses(true)}
              />
            )}
            <Button variant="secondary" label="Done" onPress={() => router.back()} />
          </Card>
        </FadeIn>
      </Screen>
    );
  }

  const puzzle = currentPuzzle(run);
  const before = positionAfter(puzzle.fen, puzzle.moves, run.ply);
  // While the opponent's reply waits, the board shows the player's move alone.
  const shownPly = replying ? run.ply - 1 : run.ply;
  const solvedWith = run.phase === 'solved' && played ? playMove(before, played) : null;
  const fen = solvedWith?.fen ?? positionAfter(puzzle.fen, puzzle.moves, shownPly);
  const lastMove = solvedWith
    ? { from: solvedWith.from, to: solvedWith.to }
    : shownPly > 0
      ? toSquares(puzzle.moves[shownPly - 1])
      : undefined;
  const missed = run.phase === 'missed';
  const left = remainingMs(run, now) ?? 0;
  const clock = formatClock(left);
  const lives = SPRINT_LIVES - run.mistakes;
  const side = readPosition(puzzle.fen).turn === 'w' ? 'White' : 'Black';

  return (
    <Screen>
      <View
        style={styles.header}
        accessible
        accessibilityLabel={`${clock} left, ${lives} of ${SPRINT_LIVES} lives, ${run.solved} solved`}>
        <View style={styles.clock}>
          <Icon name="timer" color={left <= WARNING_MS ? 'danger' : 'text'} />
          <ThemedText type="subtitle" themeColor={left <= WARNING_MS ? 'danger' : 'text'}>
            {clock}
          </ThemedText>
        </View>
        <View style={styles.lives}>
          {Array.from({ length: SPRINT_LIVES }, (_, index) => (
            <Icon
              key={index}
              name="heart"
              size={18}
              color={index < lives ? 'danger' : 'textSecondary'}
              fill={index < lives ? 'danger' : undefined}
            />
          ))}
        </View>
        <ThemedText type="smallBold" themeColor="textSecondary">
          {run.solved} solved
        </ThemedText>
      </View>
      <Board
        // Each puzzle starts on a fresh board, so moving on has no slide.
        key={`${run.id}-${run.puzzleIds.length}`}
        fen={fen}
        orientation={readPosition(puzzle.fen).turn}
        interactive={run.phase === 'solve' && !replying}
        onMove={(move) => {
          const next = playSprintMove(run, move);
          setPlayed(move);
          if (next.phase === 'solved') {
            haptic('success');
            setTimeout(() => playSound('correct'), CHIME_DELAY_MS);
          } else if (next.phase === 'missed' || next.phase === 'over') {
            haptic('error');
            playSound('wrong');
          } else haptic('tick');
          setRun(next);
        }}
        lastMove={lastMove}
        successSquare={solvedWith ? solvedWith.to : undefined}
        wrongSquare={missed && played ? played.slice(2, 4) : undefined}
        arrows={
          missed ? [[puzzle.moves[run.ply].slice(0, 2), puzzle.moves[run.ply].slice(2, 4)]] : []
        }
      />
      <ThemedText type="smallBold" themeColor="textSecondary" accessibilityLiveRegion="polite">
        {run.phase === 'solved'
          ? 'Solved!'
          : missed
            ? 'Missed. The arrow shows the right move.'
            : `${side} to move.`}
      </ThemedText>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  clock: { flexDirection: 'row', alignItems: 'center', gap: Spacing.one },
  lives: { flexDirection: 'row', gap: Spacing.one },
});
