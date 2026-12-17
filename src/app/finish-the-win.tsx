import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { ListRow, SectionTitle } from '@/components/ui';
import { WON_POSITION_GROUPS, wonPositions } from '@/content/won-positions';
import { Spacing } from '@/constants/theme';
import { wonPositionIds } from '@/play/position-wins';
import { useProgressStore } from '@/progress/store';

export default function FinishTheWinScreen() {
  const positionWins = useProgressStore((state) => state.positionWins);
  const won = wonPositionIds(positionWins);
  return (
    <Screen>
      <ThemedText themeColor="textSecondary">
        You&apos;re winning. Finish it against the strongest computer.
      </ThemedText>
      {WON_POSITION_GROUPS.map(({ group, title }) => (
        <View key={group} style={styles.group}>
          <SectionTitle>{title}</SectionTitle>
          {wonPositions
            .filter((position) => position.group === group)
            .map((position) => (
              <ListRow
                key={position.id}
                icon={won.has(position.id) ? 'check' : 'flag'}
                title={position.title}
                detail={position.tip}
                accessibilityLabel={
                  won.has(position.id) ? `${position.title}, won` : position.title
                }
                onPress={() =>
                  router.push({ pathname: '/game', params: { position: position.id } })
                }
              />
            ))}
        </View>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  group: { gap: Spacing.three },
});
