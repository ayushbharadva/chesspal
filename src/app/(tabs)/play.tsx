import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { Chip, SectionTitle, Segmented } from '@/components/ui';
import { LEVELS } from '@/content/levels';
import { type PuzzleLevel } from '@/content/types';
import { Spacing } from '@/constants/theme';
import { type ColorChoice } from '@/play/game';
import { describeTally, tally } from '@/play/records';
import { useProgressStore } from '@/progress/store';

const COLORS: readonly { value: ColorChoice; label: string }[] = [
  { value: 'w', label: 'White' },
  { value: 'random', label: 'Random' },
  { value: 'b', label: 'Black' },
];

export default function PlayScreen() {
  const level = useProgressStore((state) => state.level);
  const gameResults = useProgressStore((state) => state.gameResults);
  // Starts at the player's puzzle level until they pick another strength.
  const [chosen, setChosen] = useState<PuzzleLevel | null>(null);
  const strength = chosen ?? level ?? 1;
  const [color, setColor] = useState<ColorChoice>('w');
  const record = tally(gameResults, strength);
  const played = record.wins + record.losses + record.draws;
  return (
    <Screen edges={['top', 'left', 'right']}>
      <View style={styles.intro}>
        <ThemedText type="title" accessibilityRole="header">
          Play the computer
        </ThemedText>
        <ThemedText themeColor="textSecondary">
          Pick how strong it plays and your colour.
        </ThemedText>
      </View>
      <SectionTitle>Strength</SectionTitle>
      <View style={styles.chips}>
        {LEVELS.map((option) => (
          <Chip
            key={option.value}
            label={option.name}
            selected={option.value === strength}
            accessibilityLabel={`Computer strength: ${option.name}`}
            onPress={() => setChosen(option.value)}
          />
        ))}
      </View>
      <SectionTitle>Your colour</SectionTitle>
      <Segmented options={COLORS} value={color} onChange={setColor} />
      <Button
        icon="play"
        label="Start game"
        onPress={() =>
          router.push({ pathname: '/game', params: { strength: String(strength), color } })
        }
      />
      <Card>
        <ThemedText type="smallBold">
          {LEVELS.find((option) => option.value === strength)?.name} computer
        </ThemedText>
        <ThemedText themeColor="textSecondary">
          {played ? describeTally(record) : 'No games yet at this strength.'}
        </ThemedText>
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  intro: { gap: Spacing.two, paddingTop: Spacing.two },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
});
