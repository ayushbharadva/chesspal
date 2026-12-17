import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Board } from '@/components/board/board';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { ThemedText } from '@/components/themed-text';
import { Pill } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { type PlayGame } from '@/play/game';
import { type GameReview as Review, reviewGame, type ReviewKind } from '@/play/review';

/** Moments whose arrow is the computer's move that hurt the player; other arrows show a good move. */
const COMPUTER_MOVE_KINDS: readonly ReviewKind[] = ['allowed-mate', 'lost-piece'];

/** Steps through the player's biggest mistakes, then their best moment. */
export function GameReview({
  game,
  onBack,
}: {
  game: Pick<PlayGame, 'moves' | 'playerColor' | 'startFen'>;
  onBack: () => void;
}) {
  const [review, setReview] = useState<Review | null>(null);
  const [index, setIndex] = useState(0);

  // Waits one frame, so "Looking over your game…" shows while the review works.
  useEffect(() => {
    const timer = setTimeout(() => setReview(reviewGame(game)), 0);
    return () => clearTimeout(timer);
  }, [game]);

  if (!review) {
    return (
      <ThemedText themeColor="textSecondary" accessibilityLiveRegion="polite">
        Looking over your game…
      </ThemedText>
    );
  }

  const moments = review.goodMoment ? [...review.mistakes, review.goodMoment] : review.mistakes;
  const moment = moments[index];
  const back = <Button variant="secondary" label="Back to result" onPress={onBack} />;

  return (
    <>
      {review.mistakes.length === 0 && (
        <ThemedText type="subtitle" accessibilityRole="header">
          No big mistakes found. Nice game.
        </ThemedText>
      )}
      {moment && (
        <>
          <Board
            // Each moment is a fresh board, so stepping between them has no slide or sound.
            key={index}
            fen={moment.fen}
            orientation={game.playerColor}
            interactive={false}
            arrows={moment.arrow ? [moment.arrow] : []}
            arrowTone={COMPUTER_MOVE_KINDS.includes(moment.kind) ? 'wrong' : 'good'}
            wrongSquare={moment.tone === 'mistake' ? (moment.square ?? undefined) : undefined}
            found={moment.tone === 'good' && moment.square ? [moment.square] : []}
          />
          <Card>
            <View style={styles.heading}>
              <Pill
                tone={moment.tone === 'mistake' ? 'danger' : 'success'}
                label={
                  moment.tone === 'mistake'
                    ? `Mistake ${index + 1} of ${review.mistakes.length}`
                    : 'Good move'
                }
              />
              <ThemedText type="smallBold" themeColor="textSecondary">
                Move {moment.moveNumber}
              </ThemedText>
            </View>
            <ThemedText accessibilityLiveRegion="polite">{moment.text}</ThemedText>
            {moments.length > 1 && (
              <View style={styles.steps}>
                <View style={styles.step}>
                  <Button
                    variant="secondary"
                    label="Previous"
                    disabled={index === 0}
                    onPress={() => setIndex(index - 1)}
                  />
                </View>
                <View style={styles.step}>
                  <Button
                    variant="secondary"
                    label="Next"
                    disabled={index === moments.length - 1}
                    onPress={() => setIndex(index + 1)}
                  />
                </View>
              </View>
            )}
          </Card>
        </>
      )}
      {back}
    </>
  );
}

const styles = StyleSheet.create({
  heading: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  steps: { flexDirection: 'row', gap: Spacing.three },
  step: { flex: 1 },
});
