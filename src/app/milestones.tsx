import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { useShallow } from 'zustand/react/shallow';

import { Card } from '@/components/card';
import { MilestoneBadge } from '@/components/milestones/milestone-badge';
import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { Pill, ProgressBar } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { milestoneValues } from '@/milestones/measure';
import {
  type EarnedMilestone,
  type Milestone,
  milestoneProgress,
  MILESTONES,
  type MilestoneValues,
  TOTAL_TIERS,
} from '@/milestones/milestones';
import { useProgressStore } from '@/progress/store';

export default function MilestonesScreen() {
  const sources = useProgressStore(
    useShallow((state) => ({
      attempts: state.attempts,
      completions: state.completions,
      lessonProgress: state.lessonProgress,
      rating: state.rating,
      courseProgress: state.courseProgress,
      gameResults: state.gameResults,
      sprintRuns: state.sprintRuns,
      sprintBests: state.sprintBests,
      positionWins: state.positionWins,
      routeRuns: state.routeRuns,
      visionScores: state.visionScores,
      skillProgress: state.skillProgress,
    })),
  );
  const earned = useProgressStore((state) => state.earnedMilestones);
  const values = useMemo(() => milestoneValues(sources), [sources]);
  // Milestones with a tier earned come first, keeping their order otherwise.
  const ordered = [...MILESTONES].sort(
    (first, second) =>
      Number(milestoneProgress(second, values, earned).tier > 0) -
      Number(milestoneProgress(first, values, earned).tier > 0),
  );
  return (
    <Screen>
      <ThemedText themeColor="textSecondary" style={styles.intro}>
        {`Earned ${earned.length} of ${TOTAL_TIERS}.`}
      </ThemedText>
      {ordered.map((milestone) => (
        <MilestoneCard key={milestone.id} milestone={milestone} values={values} earned={earned} />
      ))}
    </Screen>
  );
}

function MilestoneCard({
  milestone,
  values,
  earned,
}: {
  milestone: Milestone;
  values: MilestoneValues;
  earned: readonly EarnedMilestone[];
}) {
  const { tier, tiers, nextGoal, value } = milestoneProgress(milestone, values, earned);
  const tiersLabel = `${tier} of ${tiers}`;
  const goal = nextGoal === null ? 'All done' : milestone.goalText(nextGoal);
  const count = nextGoal !== null && milestone.counted ? `${value} / ${nextGoal}` : null;
  return (
    <Card>
      <View
        style={styles.card}
        accessible
        accessibilityLabel={`${milestone.title}, ${tiersLabel}. ${goal}${count ? `, ${count}` : ''}`}>
        <View style={styles.header}>
          <MilestoneBadge id={milestone.id} earned={tier > 0} />
          <ThemedText type="subtitle" style={styles.title}>
            {milestone.title}
          </ThemedText>
          <Pill
            label={tiersLabel}
            tone={nextGoal === null ? 'success' : tier > 0 ? 'accent' : 'muted'}
          />
        </View>
        <ThemedText type="small" themeColor="textSecondary">
          {goal}
        </ThemedText>
        {count && (
          <View style={styles.progress}>
            <View style={styles.title}>
              <ProgressBar value={value / nextGoal!} />
            </View>
            <ThemedText type="small" themeColor="textSecondary">
              {count}
            </ThemedText>
          </View>
        )}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  intro: { paddingTop: Spacing.two },
  card: { gap: Spacing.two },
  header: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  title: { flex: 1 },
  progress: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
});
