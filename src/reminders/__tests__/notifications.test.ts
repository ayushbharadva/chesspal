import * as Notifications from 'expo-notifications';

import {
  cancelReminders,
  requestReminderPermission,
  scheduleReminders,
} from '@/reminders/notifications';

const mocked = jest.mocked(Notifications);

beforeEach(() => jest.clearAllMocks());

it('creates the channel before asking, and asks only when not yet allowed', async () => {
  expect(await requestReminderPermission()).toBe(true);
  expect(mocked.setNotificationChannelAsync).toHaveBeenCalledWith('daily-reminder', {
    name: 'Daily reminder',
    importance: Notifications.AndroidImportance.DEFAULT,
  });
  expect(mocked.setNotificationChannelAsync.mock.invocationCallOrder[0]).toBeLessThan(
    mocked.requestPermissionsAsync.mock.invocationCallOrder[0],
  );

  jest.clearAllMocks();
  mocked.getPermissionsAsync.mockResolvedValueOnce({ granted: true } as never);
  expect(await requestReminderPermission()).toBe(true);
  expect(mocked.requestPermissionsAsync).not.toHaveBeenCalled();

  mocked.requestPermissionsAsync.mockResolvedValueOnce({ granted: false } as never);
  expect(await requestReminderPermission()).toBe(false);
});

it('replaces all booked reminders with one per time', async () => {
  const times = [new Date(2026, 11, 8, 19, 0), new Date(2026, 11, 9, 19, 0)];
  await scheduleReminders(times);
  expect(mocked.cancelAllScheduledNotificationsAsync.mock.invocationCallOrder[0]).toBeLessThan(
    mocked.scheduleNotificationAsync.mock.invocationCallOrder[0],
  );
  expect(mocked.scheduleNotificationAsync.mock.calls.map(([request]) => request)).toEqual([
    {
      identifier: 'reminder-2026-12-08',
      content: { title: 'Time for chess', body: 'A few minutes keeps your streak going.' },
      trigger: { type: 'date', date: times[0], channelId: 'daily-reminder' },
    },
    expect.objectContaining({ identifier: 'reminder-2026-12-09' }),
  ]);
  await cancelReminders();
  expect(mocked.cancelAllScheduledNotificationsAsync).toHaveBeenCalledTimes(2);
});
