import { useEffect, useMemo } from 'react';

import { useLocalDate } from '@/hooks/use-local-date';
import { practiceDates } from '@/progress/activity';
import { useProgressStore } from '@/progress/store';
import {
  cancelReminders,
  hasReminderPermission,
  remindersSupported,
  scheduleReminders,
} from '@/reminders/notifications';
import { reminderTimes } from '@/reminders/schedule';

// Each sync waits for the one before, so two quick changes never book reminders twice.
let pendingSync: Promise<unknown> = Promise.resolve();

/** Keeps the booked reminders in step with the setting, the date and today's practice. */
export function useReminderSync() {
  const today = useLocalDate();
  const hydrated = useProgressStore((state) => state.hydrated);
  const { enabled, hour, minute } = useProgressStore((state) => state.settings.reminder);
  const completions = useProgressStore((state) => state.completions);
  const lessons = useProgressStore((state) => state.lessonProgress.attempts);
  const courseResults = useProgressStore((state) => state.courseProgress.results);
  const gameResults = useProgressStore((state) => state.gameResults);
  const sprintRuns = useProgressStore((state) => state.sprintRuns);
  const positionWins = useProgressStore((state) => state.positionWins);
  const practisedToday = useMemo(
    () =>
      practiceDates({
        completions,
        lessons,
        courseResults,
        gameResults,
        sprintRuns,
        positionWins,
      }).includes(today),
    [completions, lessons, courseResults, gameResults, sprintRuns, positionWins, today],
  );

  useEffect(() => {
    if (!remindersSupported || !hydrated) return;
    pendingSync = pendingSync
      .then(async () => {
        if (!enabled || !(await hasReminderPermission())) return cancelReminders();
        return scheduleReminders(reminderTimes({ hour, minute }, new Date(), practisedToday));
      })
      // A reminder that cannot be booked must never break the app; the next sync tries again.
      .catch(() => undefined);
  }, [hydrated, enabled, hour, minute, practisedToday, today]);
}
