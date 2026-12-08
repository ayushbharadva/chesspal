import { type ReminderSetting } from '@/progress/types';

/** Reminders are booked this far ahead, so they stop after a week away from the app. */
export const REMINDER_DAYS = 7;

/** The coming reminder times in local time, skipping today once practised or past. */
export function reminderTimes(
  reminder: Pick<ReminderSetting, 'hour' | 'minute'>,
  now: Date,
  practisedToday: boolean,
) {
  const times: Date[] = [];
  for (let day = 0; day < REMINDER_DAYS; day += 1) {
    const time = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() + day,
      reminder.hour,
      reminder.minute,
    );
    if (day === 0 && (practisedToday || time <= now)) continue;
    times.push(time);
  }
  return times;
}

/** The time as the phone writes it, such as "7:00 PM" or "19:00". */
export function formatReminderTime({ hour, minute }: Pick<ReminderSetting, 'hour' | 'minute'>) {
  return new Date(2000, 0, 1, hour, minute).toLocaleTimeString([], {
    hour: 'numeric',
    minute: '2-digit',
  });
}
