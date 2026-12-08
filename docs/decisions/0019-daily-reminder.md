# 0019: Daily reminder, a local nudge on days without practice

Date: 2026-12-09. Status: accepted; firing, restarts and the permission prompt on a real Android phone still to be checked.

## Context

The streak only helps if players come back. A daily reminder was deferred in [decision 0005](0005-daily-route-settings-board-feel.md) because it needs a library and a permission prompt. The app has no server, so the reminder has to be scheduled on the phone. In Expo SDK 57, [expo-notifications](https://docs.expo.dev/versions/v57.0.0/sdk/notifications/) keeps local notifications in Expo Go ("Local notifications (in-app notifications) remain available in Expo Go"); only push notifications from a server need a development build.

## Decision

- **Off by default, switched on in Settings.** A Reminder section has a Daily reminder switch and, while it is on, a Time row (7:00 pm by default). The permission prompt appears only when the player turns the switch on, never at first launch.
- **Only on days without practice.** A repeating Android reminder cannot check whether the player has already practised, so the app books single reminders for today and the next 6 days, skipping today once practised or past the time. Every app start, change of setting, finished practice day and change of date books the week again. If the player stays away for a week, the reminders stop.
- **One fixed message:** "Time for chess" / "A few minutes keeps your streak going." Nothing in it can go out of date between booking and showing.
- **Inexact timing.** Without Android's exact-alarm permission, expo-notifications falls back to an inexact alarm ([source](https://github.com/expo/expo/blob/sdk-57/packages/expo-notifications/android/src/main/java/expo/modules/notifications/service/delegates/ExpoSchedulingDelegate.kt)), so a reminder can arrive a few minutes late when the phone is idle. A nudge does not need the minute, and Google Play limits that permission to apps such as alarm clocks.
- **Permissions come from the library.** Its manifest adds `POST_NOTIFICATIONS` and `RECEIVE_BOOT_COMPLETED`, so booked reminders survive a restart. One channel, "Daily reminder", is created before asking, because Android 13 shows the prompt only once a channel exists.
- **Denied or turned off later:** the switch shows off, with "Notifications are off for ChessPal." and an Open phone settings button. The screen checks again on each visit and on return to the app.
- **No foreground display and no tap routing.** A reminder that comes while the app is open is not shown; tapping one opens the app where it was, which is Home on a fresh start, so a game in progress is never interrupted.
- **Android's own clock dialog** picks the time, from [@react-native-community/datetimepicker](https://docs.expo.dev/versions/v57.0.0/sdk/date-time-picker/) 9.1.0. It is familiar, accessible and included in Expo Go; building our own time list was the alternative. This is the one new library besides expo-notifications.
- **Code:** the times in `src/reminders/schedule.ts`; `src/reminders/notifications.ts` is the only file that uses expo-notifications; `src/hooks/use-reminder-sync.ts` keeps the booking current from the root layout. The setting is `settings.reminder`; older saves start with it off.
- **Web:** the section is hidden, since expo-notifications supports Android and iOS only.

## Consequences

- Without opening the app, a player gets at most a week of reminders.
- The notification uses the app icon until a white-on-transparent notification icon is added to the `expo-notifications` plugin in `app.json`; that needs a new build and is left for the release checklist.
- Both libraries add native code. Expo Go has them, but the existing preview and production builds must be rebuilt.
- iOS is not a target. The code runs there, but the clock dialog is Android-only and nothing has been checked on iOS.

## Alternatives considered

- **One repeating daily reminder:** simpler, but it fires after the player has already practised.
- **Asking after the first finished round:** more players would turn it on, but it is an unasked-for prompt; left for later.
- **Exact alarms:** needs a restricted permission for little gain.
- **Our own list of times:** no library, but a long list instead of a familiar clock.
