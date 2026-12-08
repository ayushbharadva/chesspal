// Temporary development screen: times the computer's moves on a real phone. Removed before release.
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { gameStatus } from '@/chess';
import { computerMove } from '@/chess/engine';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { levelName } from '@/content/levels';
import { PUZZLE_LEVELS, type PuzzleLevel } from '@/content/types';
import { Spacing } from '@/constants/theme';
import { ENGINE_SETTINGS } from '@/play/strengths';

/** Each strength plays itself this many times, and every move is timed. */
const GAMES = 2;
/** A game stops after this many moves by both sides, late enough to include endgames. */
const MAXIMUM_PLIES = 160;

type Timing = { average: number; slowest: number };

export default function EngineCheckScreen() {
  const [timings, setTimings] = useState<Partial<Record<PuzzleLevel, Timing>>>({});
  const [running, setRunning] = useState(false);

  async function run() {
    setRunning(true);
    setTimings({});
    for (const strength of PUZZLE_LEVELS) {
      const times: number[] = [];
      for (let game = 0; game < GAMES; game++) {
        const moves: string[] = [];
        let status = gameStatus(moves);
        while (!status.reason && moves.length < MAXIMUM_PLIES) {
          // Let the screen draw between searches.
          await new Promise((resolve) => setTimeout(resolve, 0));
          const started = performance.now();
          moves.push(computerMove(status.fen, ENGINE_SETTINGS[strength]));
          times.push(performance.now() - started);
          status = gameStatus(moves);
        }
      }
      const average = times.reduce((sum, time) => sum + time, 0) / times.length;
      setTimings((current) => ({
        ...current,
        [strength]: { average: Math.round(average), slowest: Math.round(Math.max(...times)) },
      }));
    }
    setRunning(false);
  }

  return (
    <Screen>
      <ThemedText themeColor="textSecondary">
        Plays the computer against itself at each strength and times every move. Takes a minute or
        two.
      </ThemedText>
      <Button label={running ? 'Running…' : 'Run speed check'} disabled={running} onPress={run} />
      <Card>
        {PUZZLE_LEVELS.map((strength) => (
          <View key={strength} style={styles.row}>
            <ThemedText style={styles.name}>{levelName(strength)}</ThemedText>
            <ThemedText themeColor="textSecondary">
              {timings[strength]
                ? `average ${timings[strength].average} ms · slowest ${timings[strength].slowest} ms`
                : '—'}
            </ThemedText>
          </View>
        ))}
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: Spacing.one },
  name: { flex: 1 },
});
