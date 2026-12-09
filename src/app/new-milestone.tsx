import { router, useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { Icon } from '@/components/icon';
import { MilestoneBadge } from '@/components/milestones/milestone-badge';
import { PopIn } from '@/components/motion';
import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useHaptics } from '@/hooks/use-haptics';
import { useTheme } from '@/hooks/use-theme';
import { decodeEarned, milestoneById } from '@/milestones/milestones';
import { CHIME_DELAY_MS } from '@/sounds/play-sound';

/** Opens after practice that earned milestone tiers, listed in `earned`. */
export default function NewMilestoneScreen() {
  const earned = decodeEarned(useLocalSearchParams<{ earned?: string }>().earned);
  const theme = useTheme();
  const haptic = useHaptics();
  // Milestones are silent; the haptic marks the moment.
  useEffect(() => {
    const timer = setTimeout(() => haptic('success'), CHIME_DELAY_MS);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <Screen
      edges={['top', 'bottom', 'left', 'right']}
      footer={
        <Button
          label="Continue"
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
        />
      }>
      <View style={styles.hero}>
        <PopIn delay={120}>
          <View style={[styles.trophy, { backgroundColor: theme.accentSurface }]}>
            <Icon name="trophy" size={64} color="accent" strokeWidth={2.2} />
          </View>
        </PopIn>
        <ThemedText type="title" accessibilityRole="header">
          {earned.length > 1 ? 'New milestones!' : 'New milestone!'}
        </ThemedText>
      </View>
      {earned.map(({ milestoneId, tier }) => {
        const milestone = milestoneById[milestoneId];
        const label = `${milestone.title} · ${tier} of ${milestone.goals.length}`;
        const goal = milestone.goalText(milestone.goals[tier - 1]);
        return (
          <Card key={`${milestoneId}:${tier}`}>
            <View style={styles.row} accessible accessibilityLabel={`${label}. ${goal}`}>
              <MilestoneBadge id={milestoneId} earned />
              <View style={styles.text}>
                <ThemedText type="subtitle">{label}</ThemedText>
                <View style={styles.goal}>
                  <Icon name="check" size={16} color="success" strokeWidth={2.6} />
                  <ThemedText type="small" themeColor="textSecondary" style={styles.text}>
                    {goal}
                  </ThemedText>
                </View>
              </View>
            </View>
          </Card>
        );
      })}
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { alignItems: 'center', gap: Spacing.three, paddingTop: Spacing.five },
  trophy: {
    width: 120,
    height: 120,
    borderRadius: 60,
    alignItems: 'center',
    justifyContent: 'center',
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  text: { flex: 1 },
  goal: { flexDirection: 'row', alignItems: 'center', gap: Spacing.one },
});
