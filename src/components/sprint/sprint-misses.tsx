import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { describeMove, positionAfter, readPosition, type Square } from '@/chess';
import { Board } from '@/components/board/board';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { ThemedText } from '@/components/themed-text';
import { Pill } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { puzzleById } from '@/content';

function toSquares(move: string): [Square, Square] {
  return [move.slice(0, 2) as Square, move.slice(2, 4) as Square];
}

/** After a sprint, steps through each missed puzzle's answer. */
export function SprintMisses({
  puzzleIds,
  onBack,
}: {
  puzzleIds: readonly string[];
  onBack: () => void;
}) {
  const [index, setIndex] = useState(0);
  const [ply, setPly] = useState(0);
  const puzzle = puzzleById[puzzleIds[index]];
  const fen = positionAfter(puzzle.fen, puzzle.moves, ply);
  const move = puzzle.moves[ply];
  // Even plies are the player's moves; odd ones are the opponent's replies.
  const yours = ply % 2 === 0;
  const previous = ply > 0 ? toSquares(puzzle.moves[ply - 1]) : undefined;

  function showMiss(next: number) {
    setIndex(next);
    setPly(0);
  }

  return (
    <>
      <View style={styles.heading}>
        <Pill tone="danger" label={`Miss ${index + 1} of ${puzzleIds.length}`} />
        <ThemedText type="smallBold" themeColor="textSecondary" style={styles.goal}>
          {puzzle.goal}
        </ThemedText>
      </View>
      <Board
        // Each miss starts on a fresh board; stepping through one answer slides the pieces.
        key={index}
        fen={fen}
        orientation={readPosition(puzzle.fen).turn}
        interactive={false}
        lastMove={previous ? { from: previous[0], to: previous[1] } : undefined}
        arrows={yours ? [toSquares(move)] : []}
        // The reply has no arrow, so a second arrow colour can't be misread; a ring marks where it lands.
        hintSquare={yours ? undefined : toSquares(move)[1]}
      />
      <Card>
        {puzzle.moves.length > 1 && (
          <ThemedText type="smallBold" themeColor="textSecondary">
            Answer · step {ply + 1} of {puzzle.moves.length}
          </ThemedText>
        )}
        <ThemedText type="subtitle" accessibilityLiveRegion="polite">
          {yours ? 'Your move' : 'Their reply'}: {describeMove(fen, move)}
        </ThemedText>
        <ThemedText themeColor="textSecondary">{puzzle.explanation}</ThemedText>
        {puzzle.moves.length > 1 && (
          <View style={styles.buttons}>
            <View style={styles.button}>
              <Button
                size="compact"
                variant="secondary"
                label="Previous move"
                disabled={ply === 0}
                onPress={() => setPly(ply - 1)}
              />
            </View>
            <View style={styles.button}>
              <Button
                size="compact"
                label="Next move"
                disabled={ply === puzzle.moves.length - 1}
                onPress={() => setPly(ply + 1)}
              />
            </View>
          </View>
        )}
      </Card>
      {puzzleIds.length > 1 && (
        <View style={styles.buttons}>
          <View style={styles.button}>
            <Button
              variant="secondary"
              label="Previous"
              disabled={index === 0}
              onPress={() => showMiss(index - 1)}
            />
          </View>
          <View style={styles.button}>
            <Button
              variant="secondary"
              label="Next"
              disabled={index === puzzleIds.length - 1}
              onPress={() => showMiss(index + 1)}
            />
          </View>
        </View>
      )}
      <Button variant="secondary" label="Back to result" onPress={onBack} />
    </>
  );
}

const styles = StyleSheet.create({
  heading: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  goal: { flexShrink: 1 },
  buttons: { flexDirection: 'row', gap: Spacing.three },
  button: { flex: 1 },
});
