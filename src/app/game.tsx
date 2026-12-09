import { router, useLocalSearchParams, useNavigation } from 'expo-router';
import { usePreventRemove } from 'expo-router/react-navigation';
import { useEffect, useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';

import { readPosition, type Square } from '@/chess';
import { Board } from '@/components/board/board';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { FadeIn } from '@/components/motion';
import { GameReview } from '@/components/play/game-review';
import { Screen } from '@/components/screen';
import { IconBadge } from '@/components/ui';
import { ThemedText } from '@/components/themed-text';
import { levelName } from '@/content/levels';
import { clampLevel, type WonPosition } from '@/content/types';
import { wonPositionById } from '@/content/won-positions';
import { Spacing } from '@/constants/theme';
import { useHaptics } from '@/hooks/use-haptics';
import { useMotionEnabled } from '@/hooks/use-motion';
import { REPLY_PAUSE_MS } from '@/hooks/use-reply-pause';
import { useCelebrations } from '@/hooks/use-celebrations';
import { type CoachWarning, coachWarning } from '@/play/coach';
import {
  canUndo,
  type ColorChoice,
  type GameEnd,
  isPlayerTurn,
  newGame,
  newPositionGame,
  playComputerMove,
  type PlayGame,
  playerMoveCount,
  playPlayerMove,
  resign,
  takeBack,
  undo,
} from '@/play/game';
import { type GameOutcome, recordFor } from '@/play/records';
import { useProgressStore } from '@/progress/store';
import { CHIME_DELAY_MS, playSound } from '@/sounds/play-sound';

const TITLES: Record<GameOutcome, string> = { win: 'You won!', loss: 'You lost', draw: 'Draw' };
const ENDINGS: Record<Exclude<GameEnd, 'checkmate'>, string> = {
  resigned: 'You resigned.',
  stalemate: 'Stalemate: no legal move, but no check.',
  material: 'Not enough pieces left to checkmate.',
  fifty: '50 moves with no capture or pawn move.',
  repetition: 'The same position came up three times.',
};
function ending(reason: GameEnd, outcome: GameOutcome) {
  if (reason !== 'checkmate') return ENDINGS[reason];
  return outcome === 'win' ? 'Checkmate. Well played.' : 'The computer checkmated you.';
}

/** A game against the computer: from the start, or from a won position when `position` is given. */
export default function GameScreen() {
  const params = useLocalSearchParams<{ strength?: string; color?: string; position?: string }>();
  const strength = clampLevel(Number(params.strength) || 1);
  const color: ColorChoice = params.color === 'b' || params.color === 'random' ? params.color : 'w';
  if (!params.position) return <GameBoard start={() => newGame(strength, color)} />;
  const position = wonPositionById[params.position];
  if (!position) {
    return (
      <Screen>
        <ThemedText>Position not found.</ThemedText>
        <Button variant="secondary" label="Done" onPress={() => router.back()} />
      </Screen>
    );
  }
  return <GameBoard position={position} start={() => newPositionGame(position)} />;
}

function GameBoard({ start, position }: { start: () => PlayGame; position?: WonPosition }) {
  const [game, setGame] = useState(start);
  const [confirmingResign, setConfirmingResign] = useState(false);
  const [reviewing, setReviewing] = useState(false);
  const [coaching, setCoaching] = useState<CoachWarning | null>(null);
  // Warnings answered with "Play on", so the same one is not repeated this game.
  const [dismissed, setDismissed] = useState<ReadonlySet<string>>(() => new Set());
  const coachOn = useProgressStore((state) => state.settings.coach);
  const recordGame = useProgressStore((state) => state.recordGame);
  const navigation = useNavigation();
  const haptic = useHaptics();
  const motion = useMotionEnabled();
  // While the coach's card is up, the computer waits for Take back or Play on.
  const thinking = !game.result && !isPlayerTurn(game) && !coaching;
  const outcome = game.result ? recordFor(game).outcome : null;

  // The computer replies after a short pause, so the player sees their own move land first.
  useEffect(() => {
    if (!thinking) return;
    const timer = setTimeout(() => setGame(playComputerMove(game)), motion ? REPLY_PAUSE_MS : 0);
    return () => clearTimeout(timer);
  }, [thinking, game, motion]);

  useEffect(() => {
    if (!game.result) return;
    recordGame(game);
    if (recordFor(game).outcome === 'win') {
      haptic('success');
      setTimeout(() => playSound('correct'), CHIME_DELAY_MS);
    }
    // Only the end of a game matters here; `haptic` is a new function every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game.result]);
  useCelebrations(Boolean(game.result));

  // A game in progress is never saved, so leaving it asks first.
  usePreventRemove(!game.result && game.moves.length > 0, ({ data }) =>
    Alert.alert('Leave this game?', "It won't be saved.", [
      { text: 'Stay', style: 'cancel' },
      { text: 'Leave', style: 'destructive', onPress: () => navigation.dispatch(data.action) },
    ]),
  );

  function restart() {
    setGame(start());
    setCoaching(null);
    setDismissed(new Set());
  }

  const last = game.moves.at(-1);
  const lastMove = last
    ? { from: last.slice(0, 2) as Square, to: last.slice(2, 4) as Square }
    : undefined;
  const status = thinking
    ? 'Thinking…'
    : readPosition(game.fen).inCheck
      ? 'Check! Your move.'
      : 'Your move.';

  return (
    <Screen>
      <ThemedText themeColor="textSecondary">
        {`${position ? 'Finish the win' : `${levelName(game.strength)} computer`} · you play ${
          game.playerColor === 'w' ? 'White' : 'Black'
        }`}
      </ThemedText>
      {position && !reviewing && <ThemedText type="small">{position.tip}</ThemedText>}
      {reviewing ? (
        <GameReview game={game} onBack={() => setReviewing(false)} />
      ) : (
        <>
          <Board
            // Undo and a new game start a fresh board, skipping the slide and sound of a move.
            key={`${game.id}-${game.undos}-${game.takeBacks}`}
            fen={game.fen}
            orientation={game.playerColor}
            interactive={isPlayerTurn(game)}
            onMove={(move) => {
              setConfirmingResign(false);
              const next = playPlayerMove(game, move);
              const warning =
                coachOn && !next.result ? coachWarning(game.fen, move, dismissed) : null;
              if (warning) haptic('tick');
              setCoaching(warning);
              setGame(next);
            }}
            lastMove={lastMove}
            wrongSquare={coaching?.square ?? undefined}
          />
          {game.result && outcome ? (
            <FadeIn>
              <Card>
                <ThemedText type="headline" accessibilityRole="header">
                  {position && outcome !== 'win' ? 'Not yet' : TITLES[outcome]}
                </ThemedText>
                <ThemedText themeColor="textSecondary">
                  {ending(game.result.reason, outcome)}
                </ThemedText>
                <Button
                  icon={position ? 'rotate-ccw' : 'play'}
                  label={position ? 'Try again' : 'Play again'}
                  onPress={restart}
                />
                {playerMoveCount(game) > 0 && (
                  <Button
                    variant="secondary"
                    icon="eye"
                    label="Review game"
                    onPress={() => setReviewing(true)}
                  />
                )}
                <Button variant="secondary" label="Done" onPress={() => router.back()} />
              </Card>
            </FadeIn>
          ) : coaching ? (
            <Card>
              <View style={styles.coach}>
                <IconBadge name="lightbulb" size={36} />
                <ThemedText type="subtitle">Coach</ThemedText>
              </View>
              <ThemedText accessibilityLiveRegion="polite">{coaching.text}</ThemedText>
              <Button
                icon="undo-2"
                label="Take back"
                onPress={() => {
                  setCoaching(null);
                  setGame(takeBack(game));
                }}
              />
              <Button
                variant="secondary"
                label="Play on"
                onPress={() => {
                  setDismissed(new Set([...dismissed, coaching.key]));
                  setCoaching(null);
                }}
              />
            </Card>
          ) : confirmingResign ? (
            <Card>
              <ThemedText type="subtitle">Resign this game?</ThemedText>
              <Button
                icon="flag"
                label="Resign"
                onPress={() => {
                  setConfirmingResign(false);
                  setGame(resign(game));
                }}
              />
              <Button
                variant="secondary"
                label="Keep playing"
                onPress={() => setConfirmingResign(false)}
              />
            </Card>
          ) : (
            <>
              <ThemedText
                type="smallBold"
                themeColor="textSecondary"
                accessibilityLiveRegion="polite">
                {status}
              </ThemedText>
              <View style={styles.actions}>
                <View style={styles.action}>
                  <Button
                    variant="secondary"
                    icon="undo-2"
                    label="Undo"
                    disabled={!canUndo(game)}
                    onPress={() => setGame(undo(game))}
                  />
                </View>
                <View style={styles.action}>
                  <Button
                    variant="secondary"
                    icon="flag"
                    label="Resign"
                    disabled={thinking}
                    onPress={() => setConfirmingResign(true)}
                  />
                </View>
              </View>
            </>
          )}
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  actions: { flexDirection: 'row', gap: Spacing.three },
  coach: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  action: { flex: 1 },
});
