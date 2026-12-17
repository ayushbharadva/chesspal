import { router, useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';

import { ActivityBar } from '@/components/activity-bar';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { Icon } from '@/components/icon';
import { CountUp, PopIn } from '@/components/motion';
import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useHaptics } from '@/hooks/use-haptics';
import { useLocalDate } from '@/hooks/use-local-date';
import { useTheme } from '@/hooks/use-theme';
import { practiceDates } from '@/progress/activity';
import { useProgressStore } from '@/progress/store';
import { CHIME_DELAY_MS, playSound } from '@/sounds/play-sound';
import { activityStreak } from '@/utils/date-key';

/**
 * Opens from Home's streak pill, or with `celebrate` after the day's first finished practice.
 * With `milestones`, Continue leads on to the milestones that practice earned.
 */
export default function StreakScreen() {
  const params = useLocalSearchParams<{ celebrate?: string; milestones?: string }>();
  const celebrate = params.celebrate === '1';
  const today = useLocalDate();
  const theme = useTheme();
  const haptic = useHaptics();
  const completions = useProgressStore((state) => state.completions);
  const lessons = useProgressStore((state) => state.lessonProgress.attempts);
  const courseResults = useProgressStore((state) => state.courseProgress.results);
  const gameResults = useProgressStore((state) => state.gameResults);
  const sprintRuns = useProgressStore((state) => state.sprintRuns);
  const positionWins = useProgressStore((state) => state.positionWins);
  const streak = activityStreak(
    practiceDates({ completions, lessons, courseResults, gameResults, sprintRuns, positionWins }),
    today,
  );
  // Celebrate once as the screen opens after practice; opening it from Home stays quiet.
  useEffect(() => {
    if (!celebrate) return;
    const timer = setTimeout(() => {
      haptic('success');
      playSound('correct');
    }, CHIME_DELAY_MS);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <Screen
      edges={['top', 'bottom', 'left', 'right']}
      footer={
        <Button
          label="Continue"
          onPress={() =>
            params.milestones
              ? router.replace({
                  pathname: '/new-milestone',
                  params: { earned: params.milestones },
                })
              : router.canGoBack()
                ? router.back()
                : router.replace('/')
          }
        />
      }>
      <View style={styles.hero} accessible accessibilityLabel={`${streak} day streak`}>
        <PopIn delay={celebrate ? 120 : 0}>
          <View style={[styles.flame, { backgroundColor: theme.accentSurface }]}>
            <Icon name="flame" size={72} color="streak" fill="streak" strokeWidth={2.2} />
          </View>
        </PopIn>
        <CountUp from={celebrate ? Math.max(0, streak - 1) : streak} value={streak}>
          {(shown) => (
            <ThemedText type="display" themeColor="streak" style={styles.count}>
              {String(shown)}
            </ThemedText>
          )}
        </CountUp>
        <ThemedText type="title" accessibilityRole="header">
          day streak
        </ThemedText>
        <ThemedText themeColor="textSecondary" style={styles.note}>
          {streak === 0
            ? 'Finish a puzzle round or a lesson to start one.'
            : streak === 1
              ? 'You started a streak. Play tomorrow to keep it going.'
              : 'Play tomorrow to keep it going.'}
        </ThemedText>
      </View>
      <Card>
        <ActivityBar />
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { alignItems: 'center', gap: Spacing.two, paddingTop: Spacing.five },
  flame: {
    width: 136,
    height: 136,
    borderRadius: 68,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.two,
  },
  count: { fontSize: 72, lineHeight: 80 },
  note: { textAlign: 'center' },
});
