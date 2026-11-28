import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { describeMove, playMove, positionAfter, readPosition, type Square } from '@/chess';
import { Board } from '@/components/board/board';
import { Piece } from '@/components/board/piece';
import { Button, IconButton } from '@/components/button';
import { Card } from '@/components/card';
import { type IconName } from '@/components/icon';
import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { RoutePath } from '@/components/route-path';
import { IconBadge, ListRow, ProgressBar } from '@/components/ui';
import { puzzleById } from '@/content';
import { refutationFor } from '@/content/refutations';
import { levelName } from '@/content/levels';
import { skillById } from '@/content/skills';
import { Spacing } from '@/constants/theme';
import { routeSteps, SAFE_HELPED_POINTS, SAFE_POINTS, STEEP_POINTS } from '@/daily-route/route';
import { useHaptics } from '@/hooks/use-haptics';
import { useReplyPause } from '@/hooks/use-reply-pause';
import { CHIME_DELAY_MS, playSound } from '@/sounds/play-sound';
import { type Session } from '@/progress/types';
import { RUNG_NAMES } from '@/skills/ladder';
import { wrongMoveMessage } from '@/workout/refutation';
import { useProgressStore } from '@/progress/store';
import { formatRatingChange } from '@/workout/rating';

export default function WorkoutScreen() {
  const session = useProgressStore((state) => state.currentSession);
  const hydrated = useProgressStore((state) => state.hydrated);
  const answer = useProgressStore((state) => state.answer);
  const hint = useProgressStore((state) => state.hint);
  const reveal = useProgressStore((state) => state.reveal);
  const replayStep = useProgressStore((state) => state.replayStep);
  const next = useProgressStore((state) => state.continuePractice);
  const chooseRoute = useProgressStore((state) => state.chooseRoute);
  const undoWrong = useProgressStore((state) => state.undoWrongMove);
  const resetPuzzle = useProgressStore((state) => state.resetPuzzle);
  const leavePractice = useProgressStore((state) => state.leavePractice);
  // Leaving part-way starts the unfinished puzzle over next time.
  useEffect(() => leavePractice, [leavePractice]);
  // The move tip is only for the first few puzzles a player ever sees.
  const newPlayer = useProgressStore((state) => state.attempts.length < 3);
  const haptic = useHaptics();
  const [ruleMessage, setRuleMessage] = useState('');
  const replying = useReplyPause(
    `${session?.id}:${session?.index}`,
    session?.ply ?? 0,
    session?.phase === 'solve',
  );
  // Back one move and Reset jump the board back: a fresh board skips the slide and sound.
  const [takebacks, setTakebacks] = useState(0);
  // Rest on the wrong move for a moment before the opponent's reply.
  const refuting = useReplyPause(
    `${session?.id}:${session?.index}:${takebacks}`,
    session?.wrongMove ? 1 : 0,
    session?.phase === 'solve',
  );
  if (!hydrated)
    return (
      <Screen>
        <ThemedText>Loading your puzzles…</ThemedText>
      </Screen>
    );
  if (!session || session.phase === 'complete')
    return (
      <Screen>
        <ThemedText>No puzzles in progress.</ThemedText>
        <Button
          label={session ? 'See results' : 'Go home'}
          onPress={() => router.replace(session ? '/result' : '/')}
        />
      </Screen>
    );
  if (session.route?.choosing)
    return (
      <Screen>
        <RouteProgress session={session} />
        <View style={styles.heading}>
          <ThemedText type="title" accessibilityRole="header">
            Pick your next puzzle.
          </ThemedText>
          <ThemedText themeColor="textSecondary">Hard puzzles score double.</ThemedText>
        </View>
        <ListRow
          icon="shield"
          title="Normal"
          detail={`${SAFE_POINTS} points, or ${SAFE_HELPED_POINTS} with help`}
          accessibilityLabel="Choose a normal puzzle"
          onPress={() => {
            haptic('tick');
            chooseRoute(false);
          }}
        />
        <ListRow
          icon="mountain"
          title="Hard"
          detail={`${STEEP_POINTS} points, or 0 with help`}
          accessibilityLabel="Choose a hard puzzle"
          onPress={() => {
            haptic('tick');
            chooseRoute(true);
          }}
        />
      </Screen>
    );
  const puzzle = puzzleById[session.puzzleIds[session.index]];
  const settledFen = session.acceptedFen ?? positionAfter(puzzle.fen, puzzle.moves, session.ply);
  // A wrong move stays on the board with the opponent's stored reply.
  const refutation = session.wrongMove
    ? refutationFor(puzzle.id, session.ply, session.wrongMove)
    : undefined;
  const afterWrong = session.wrongMove ? playMove(settledFen, session.wrongMove).fen : null;
  const reply = afterWrong && refutation?.reply ? playMove(afterWrong, refutation.reply) : null;
  // Only the warm-up names the theme; later rounds test recognition.
  const themeNamed = !(session.skill && session.skill.rung > 1);
  // Rest on the player's move for a moment before showing the opponent's reply.
  const shownReply = refuting ? null : reply;
  const fen = replying
    ? positionAfter(puzzle.fen, puzzle.moves, session.ply - 1)
    : (shownReply?.fen ?? afterWrong ?? settledFen);
  const orientation = readPosition(puzzle.fen).turn;
  const expected =
    session.phase === 'solve' ? playMove(settledFen, puzzle.moves[session.ply]) : null;
  const previous = shownReply
    ? shownReply
    : afterWrong
      ? playMove(settledFen, session.wrongMove!)
      : replying
        ? playMove(
            positionAfter(puzzle.fen, puzzle.moves, session.ply - 2),
            puzzle.moves[session.ply - 2],
          )
        : session.phase === 'feedback' && session.acceptedMove
          ? {
              from: session.acceptedMove.slice(0, 2) as Square,
              to: session.acceptedMove.slice(2, 4) as Square,
            }
          : session.ply > 0
            ? playMove(
                positionAfter(puzzle.fen, puzzle.moves, session.ply - 1),
                puzzle.moves[session.ply - 1],
              )
            : undefined;
  const lastResult = session.results.at(-1);
  const route = session.route;
  function play(move: string) {
    setRuleMessage('');
    answer(move);
    const after = useProgressStore.getState().currentSession;
    if (after?.phase === 'feedback') {
      haptic('success');
      // A mate already has its own fanfare, and help earns the move sound alone.
      const earned = after.results.at(-1)?.independent;
      if (earned && !readPosition(after.acceptedFen!).checkmate)
        setTimeout(() => playSound('correct'), CHIME_DELAY_MS);
    } else if (after?.lastWrong || after?.wrongMove) {
      haptic('error');
      playSound('wrong');
    } else haptic('tick');
  }
  const footer =
    session.phase === 'solve' && session.wrongMove ? (
      <View style={styles.iconActions}>
        {session.ply > 0 && (
          <IconButton
            icon="undo-2"
            accessibilityLabel="Back one move"
            disabled={refuting}
            onPress={() => {
              setTakebacks((count) => count + 1);
              undoWrong();
            }}
          />
        )}
        <IconButton
          icon="rotate-ccw"
          accessibilityLabel="Reset"
          disabled={refuting}
          onPress={() => {
            setTakebacks((count) => count + 1);
            resetPuzzle();
          }}
        />
      </View>
    ) : session.phase === 'solve' ? (
      <View style={styles.actions}>
        <View style={styles.action}>
          <Button
            size="compact"
            variant="secondary"
            icon="lightbulb"
            label={session.hintsShown ? 'Another hint' : 'Hint'}
            disabled={session.hintsShown >= 3}
            onPress={() => {
              setRuleMessage('');
              hint();
            }}
          />
        </View>
        <View style={styles.action}>
          <Button
            size="compact"
            variant="secondary"
            icon="eye"
            label="Show answer"
            onPress={() => {
              setRuleMessage('');
              reveal();
            }}
          />
        </View>
      </View>
    ) : session.phase === 'replay' ? (
      <View style={styles.actions}>
        <View style={styles.action}>
          <Button
            size="compact"
            variant="secondary"
            label="Previous move"
            disabled={session.ply === 0}
            onPress={() => replayStep(-1)}
          />
        </View>
        <View style={styles.action}>
          <Button size="compact" label="Next move" onPress={() => replayStep(1)} />
        </View>
      </View>
    ) : (
      <Button
        icon="arrow-right"
        label={session.index === session.puzzleIds.length - 1 ? 'See results' : 'Next puzzle'}
        onPress={() => {
          setRuleMessage('');
          if (next()) router.replace('/result');
        }}
      />
    );
  return (
    <Screen footer={footer}>
      <View style={styles.heading}>
        <View style={styles.progressRow}>
          <ThemedText type="label" themeColor="textSecondary" style={styles.progressLabel}>
            {`Puzzle ${session.index + 1} of ${session.puzzleIds.length}`}
            {route?.taken.includes(session.index) ? ' · Hard' : ''}
            {session.mode === 'review' ? ' · Review' : ''}
            {/* Practice rounds mix levels, so each puzzle names its own. */}
            {route || session.skill ? '' : ` · ${levelName(puzzle.level)}`}
            {session.skill
              ? ` · ${skillById[session.skill.theme].name} · ${RUNG_NAMES[session.skill.rung]}`
              : ''}
          </ThemedText>
          <TurnBadge color={orientation} />
        </View>
        {route ? (
          <RouteProgress session={session} />
        ) : (
          <ProgressBar
            value={
              (session.index + (session.phase === 'feedback' ? 1 : 0)) / session.puzzleIds.length
            }
          />
        )}
        <ThemedText type="headline" accessibilityRole="header">
          {themeNamed ? puzzle.goal : 'Find the best move'}
        </ThemedText>
        {newPlayer && session.phase === 'solve' && !session.wrongMove && (
          <ThemedText type="small" themeColor="textSecondary">
            Tap or drag a piece to move.
          </ThemedText>
        )}
      </View>
      <Board
        key={`${session.index}:${takebacks}`}
        fen={fen}
        orientation={orientation}
        interactive={session.phase === 'solve' && !replying && !session.wrongMove}
        onMove={play}
        onIllegalMove={() => {
          haptic('error');
          setRuleMessage("That piece can't move there.");
        }}
        lastMove={previous}
        hintSquare={session.hintsShown >= 2 && !session.wrongMove ? expected?.from : undefined}
        successSquare={
          session.phase === 'feedback' && lastResult?.independent ? previous?.to : undefined
        }
        wrongSquare={shownReply?.to}
      />
      {ruleMessage ? (
        <ThemedText type="small" themeColor="textSecondary" accessibilityLiveRegion="polite">
          {ruleMessage}
        </ThemedText>
      ) : null}
      {session.wrongMove && refutation && !refuting && (
        <Card variant="danger">
          <Feedback icon="x" tone="danger" title="Not quite.">
            {wrongMoveMessage(puzzle, session.ply, session.wrongMove, refutation, themeNamed)}
          </Feedback>
        </Card>
      )}
      {session.lastWrong && (
        <Card variant="danger">
          <Feedback icon="x" tone="danger" title="Not quite. Try again.">
            Look for checks, captures and threats.
          </Feedback>
        </Card>
      )}
      {session.phase === 'solve' && session.hintsShown > 0 && !session.wrongMove && (
        <Card variant="accent">
          <Feedback icon="lightbulb" tone="accent" title={`Hint ${session.hintsShown}`}>
            {session.hintsShown === 1
              ? puzzle.hints[0]
              : session.hintsShown === 2
                ? `Look at the piece on ${expected?.from}.`
                : describeMove(settledFen, puzzle.moves[session.ply])}
          </Feedback>
        </Card>
      )}
      {session.phase === 'replay' && (
        <Card variant="accent">
          <Feedback
            icon="play"
            tone="accent"
            title={`Answer · move ${session.ply} of ${puzzle.moves.length}`}>
            {describeMove(fen, puzzle.moves[session.ply])}
          </Feedback>
        </Card>
      )}
      {session.phase === 'feedback' && (
        <Card variant={lastResult?.independent ? 'success' : 'accent'}>
          <Feedback
            icon={lastResult?.independent ? 'check' : 'sparkles'}
            tone={lastResult?.independent ? 'success' : 'accent'}
            title={lastResult?.independent ? 'Correct!' : 'Solved with help'}
            ratingChange={lastResult?.ratingChange}
            live>
            {puzzle.explanation}
          </Feedback>
        </Card>
      )}
    </Screen>
  );
}

function RouteProgress({ session }: { session: Session }) {
  return <RoutePath steps={routeSteps(session)} />;
}

/** Whose move it is, shown with that side's king from the player's piece set. */
function TurnBadge({ color }: { color: 'w' | 'b' }) {
  return (
    <View style={styles.turn}>
      <View style={styles.turnPiece}>
        <Piece piece={{ color, type: 'k' }} />
      </View>
      <ThemedText type="smallBold" themeColor="textSecondary">
        {color === 'w' ? 'White' : 'Black'} to move
      </ThemedText>
    </View>
  );
}

/** Icon, title and body for hint, mistake and success messages. */
function Feedback({
  icon,
  tone,
  title,
  children,
  ratingChange,
  live = false,
}: {
  icon: IconName;
  tone: 'accent' | 'success' | 'danger';
  title: string;
  children: string;
  /** Shown beside the title after a rated first try. */
  ratingChange?: number;
  live?: boolean;
}) {
  return (
    <View style={styles.feedback}>
      <IconBadge name={icon} tone={tone} size={36} solid />
      <View style={styles.feedbackText}>
        <View style={styles.feedbackTitle}>
          <ThemedText
            type={live ? 'headline' : 'smallBold'}
            themeColor={live ? 'text' : tone}
            accessibilityLiveRegion="polite"
            style={styles.feedbackTitleText}>
            {title}
          </ThemedText>
          {ratingChange !== undefined && (
            <ThemedText
              type="subtitle"
              themeColor={ratingChange < 0 ? 'danger' : 'success'}
              accessibilityLabel={`Rating ${formatRatingChange(ratingChange)}`}>
              {formatRatingChange(ratingChange)}
            </ThemedText>
          )}
        </View>
        <ThemedText>{children}</ThemedText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  heading: { gap: Spacing.two },
  progressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  progressLabel: { flex: 1 },
  turn: { flexDirection: 'row', alignItems: 'center', gap: Spacing.one + Spacing.half },
  turnPiece: { width: 24, height: 24, alignItems: 'center', justifyContent: 'center' },
  actions: { flexDirection: 'row', gap: Spacing.two },
  iconActions: { flexDirection: 'row', justifyContent: 'center', gap: Spacing.three },
  action: { flex: 1 },
  feedback: { flexDirection: 'row', gap: Spacing.three, alignItems: 'flex-start' },
  feedbackText: { flex: 1, gap: Spacing.one },
  feedbackTitle: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  feedbackTitleText: { flex: 1 },
});
