import { formatReminderTime, REMINDER_DAYS, reminderTimes } from '@/reminders/schedule';

const evening = { hour: 19, minute: 0 };

it('books today and the next six days when today is not practised and the time is ahead', () => {
  const times = reminderTimes(evening, new Date(2026, 11, 8, 9, 0), false);
  expect(times).toHaveLength(REMINDER_DAYS);
  expect(times[0]).toEqual(new Date(2026, 11, 8, 19, 0));
  expect(times.at(-1)).toEqual(new Date(2026, 11, 14, 19, 0));
});

it('skips today once practised', () => {
  const times = reminderTimes(evening, new Date(2026, 11, 8, 9, 0), true);
  expect(times).toHaveLength(REMINDER_DAYS - 1);
  expect(times[0]).toEqual(new Date(2026, 11, 9, 19, 0));
});

it('skips today once the time has passed, including the exact minute', () => {
  expect(reminderTimes(evening, new Date(2026, 11, 8, 20, 0), false)[0]).toEqual(
    new Date(2026, 11, 9, 19, 0),
  );
  expect(reminderTimes(evening, new Date(2026, 11, 8, 19, 0), false)[0]).toEqual(
    new Date(2026, 11, 9, 19, 0),
  );
});

it('crosses the end of a month and a year', () => {
  const times = reminderTimes({ hour: 8, minute: 30 }, new Date(2026, 11, 29, 12, 0), false);
  expect(times.map((time) => [time.getMonth(), time.getDate()])).toEqual([
    [11, 30],
    [11, 31],
    [0, 1],
    [0, 2],
    [0, 3],
    [0, 4],
  ]);
  expect(times[2].getFullYear()).toBe(2027);
  expect(times.every((time) => time.getHours() === 8 && time.getMinutes() === 30)).toBe(true);
});

it('keeps the local hour across a clock change', () => {
  // Many zones change clocks in late March; dates are built field by field, so the hour holds.
  const times = reminderTimes(evening, new Date(2026, 2, 26, 9, 0), false);
  expect(times.every((time) => time.getHours() === 19 && time.getMinutes() === 0)).toBe(true);
});

it('writes the time the way the phone does', () => {
  const expected = new Date(2000, 0, 1, 19, 5).toLocaleTimeString([], {
    hour: 'numeric',
    minute: '2-digit',
  });
  expect(formatReminderTime({ hour: 19, minute: 5 })).toBe(expected);
  expect(formatReminderTime({ hour: 19, minute: 5 })).toMatch(/7:05\s?PM|19:05/);
});
