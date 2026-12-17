import { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { AppState, Linking, StyleSheet, Switch, View } from 'react-native';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { PieceSetPicker } from '@/components/piece-set-picker';
import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { ListRow, SectionTitle, Segmented } from '@/components/ui';
import { levelName } from '@/content/levels';
import { Spacing } from '@/constants/theme';
import { useHaptics } from '@/hooks/use-haptics';
import { useTheme } from '@/hooks/use-theme';
import { useProgressStore } from '@/progress/store';
import { type Appearance } from '@/progress/types';
import {
  hasReminderPermission,
  remindersSupported,
  requestReminderPermission,
} from '@/reminders/notifications';
import { formatReminderTime } from '@/reminders/schedule';
import { playSound } from '@/sounds/play-sound';

const APPEARANCES: readonly { value: Appearance; label: string }[] = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
];

export default function SettingsScreen() {
  const theme = useTheme();
  const haptic = useHaptics();
  const settings = useProgressStore((state) => state.settings);
  const level = useProgressStore((state) => state.level);
  const updateSettings = useProgressStore((state) => state.updateSettings);
  return (
    <Screen>
      <SectionTitle>Appearance</SectionTitle>
      <Segmented
        options={APPEARANCES}
        value={settings.appearance}
        onChange={(appearance) => updateSettings({ appearance })}
      />
      <SectionTitle>Pieces</SectionTitle>
      <PieceSetPicker
        value={settings.pieceSet}
        onChange={(pieceSet) => {
          haptic('tick');
          updateSettings({ pieceSet });
        }}
      />
      <SectionTitle>Feel</SectionTitle>
      <Card>
        <View style={styles.row}>
          <View style={styles.rowText}>
            <ThemedText type="subtitle">Haptic feedback</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              A light buzz on each move.
            </ThemedText>
          </View>
          <Switch
            accessibilityLabel="Haptic feedback"
            value={settings.haptics}
            trackColor={{ true: theme.accentFill, false: theme.surfaceMuted }}
            thumbColor={theme.pieceWhite}
            onValueChange={(haptics) => {
              updateSettings({ haptics });
              if (haptics) haptic('tick');
            }}
          />
        </View>
        <View style={styles.row}>
          <View style={styles.rowText}>
            <ThemedText type="subtitle">Sound effects</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              Quiet sounds that follow your silent switch.
            </ThemedText>
          </View>
          <Switch
            accessibilityLabel="Sound effects"
            value={settings.sounds}
            trackColor={{ true: theme.accentFill, false: theme.surfaceMuted }}
            thumbColor={theme.pieceWhite}
            onValueChange={(sounds) => {
              updateSettings({ sounds });
              playSound('move');
            }}
          />
        </View>
      </Card>
      {remindersSupported && <ReminderSection />}
      <SectionTitle>Puzzles</SectionTitle>
      <ListRow
        icon="puzzle"
        title="Puzzle level"
        detail={levelName(level)}
        onPress={() => router.push('/level')}
      />
      {__DEV__ && (
        <ListRow
          icon="target"
          title="Engine speed check"
          detail="Development only"
          onPress={() => router.push('/engine-check')}
        />
      )}
      <ThemedText type="small" themeColor="textSecondary">
        Your progress stays on this phone. No account needed.
      </ThemedText>
    </Screen>
  );
}

function ReminderSection() {
  const theme = useTheme();
  const reminder = useProgressStore((state) => state.settings.reminder);
  const updateSettings = useProgressStore((state) => state.updateSettings);
  // True when the phone does not let ChessPal show notifications.
  const [blocked, setBlocked] = useState(false);
  const watching = reminder.enabled || blocked;

  // Checked on each visit and on return from phone settings, where the player may change it.
  useFocusEffect(
    useCallback(() => {
      if (!watching) return;
      const check = () =>
        void hasReminderPermission().then(
          (granted) => setBlocked(!granted),
          () => undefined,
        );
      check();
      const subscription = AppState.addEventListener('change', (state) => {
        if (state === 'active') check();
      });
      return () => subscription.remove();
    }, [watching]),
  );

  async function switchReminder(on: boolean) {
    const granted = on && (await requestReminderPermission().catch(() => false));
    setBlocked(on && !granted);
    updateSettings({ reminder: { ...reminder, enabled: granted } });
  }

  const on = reminder.enabled && !blocked;
  return (
    <>
      <SectionTitle>Reminder</SectionTitle>
      <Card>
        <View style={styles.row}>
          <View style={styles.rowText}>
            <ThemedText type="subtitle">Daily reminder</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              {on
                ? `We'll remind you at ${formatReminderTime(reminder)} on days you haven't played.`
                : "A nudge on days you haven't played."}
            </ThemedText>
          </View>
          <Switch
            accessibilityLabel="Daily reminder"
            value={on}
            trackColor={{ true: theme.accentFill, false: theme.surfaceMuted }}
            thumbColor={theme.pieceWhite}
            onValueChange={(value) => void switchReminder(value)}
          />
        </View>
        {blocked && (
          <>
            <ThemedText type="small" themeColor="textSecondary">
              Notifications are off for ChessPal.
            </ThemedText>
            <Button
              variant="secondary"
              label="Open phone settings"
              onPress={() => void Linking.openSettings()}
            />
          </>
        )}
      </Card>
      {on && (
        <ListRow
          icon="timer"
          title="Time"
          detail={formatReminderTime(reminder)}
          accessibilityLabel={`Reminder time: ${formatReminderTime(reminder)}`}
          onPress={() =>
            DateTimePickerAndroid.open({
              value: new Date(2000, 0, 1, reminder.hour, reminder.minute),
              mode: 'time',
              onValueChange: (_event, time) =>
                updateSettings({
                  reminder: { ...reminder, hour: time.getHours(), minute: time.getMinutes() },
                }),
            })
          }
        />
      )}
    </>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  rowText: { flex: 1, gap: Spacing.half },
});
