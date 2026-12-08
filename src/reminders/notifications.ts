import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import { dateKey } from '@/utils/date-key';

/** Notifications do not work in the web preview. */
export const remindersSupported = Platform.OS !== 'web';

const CHANNEL_ID = 'daily-reminder';

/** Android files every notification under a channel the player can mute in system settings. */
async function ensureChannel() {
  await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
    name: 'Daily reminder',
    importance: Notifications.AndroidImportance.DEFAULT,
  });
}

export async function hasReminderPermission() {
  return (await Notifications.getPermissionsAsync()).granted;
}

/** Android 13 shows its permission prompt only once a channel exists. */
export async function requestReminderPermission() {
  await ensureChannel();
  if (await hasReminderPermission()) return true;
  return (await Notifications.requestPermissionsAsync()).granted;
}

/** Replaces every booked reminder; ChessPal sends no other notifications. */
export async function scheduleReminders(times: readonly Date[]) {
  await Notifications.cancelAllScheduledNotificationsAsync();
  await ensureChannel();
  for (const time of times) {
    await Notifications.scheduleNotificationAsync({
      identifier: `reminder-${dateKey(time)}`,
      content: { title: 'Time for chess', body: 'A few minutes keeps your streak going.' },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: time,
        channelId: CHANNEL_ID,
      },
    });
  }
}

export function cancelReminders() {
  return Notifications.cancelAllScheduledNotificationsAsync();
}
