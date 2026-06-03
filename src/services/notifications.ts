import * as Notifications from 'expo-notifications';

// Show reminders as a banner when the app is foregrounded.
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

/** Ask for notification permission (returns whether it's granted). */
export async function ensureNotificationPermission(): Promise<boolean> {
  try {
    let { status } = await Notifications.getPermissionsAsync();
    if (status !== 'granted') {
      status = (await Notifications.requestPermissionsAsync()).status;
    }
    return status === 'granted';
  } catch {
    return false;
  }
}

/** Schedule a single repeating daily reminder at the given local time. */
export async function scheduleDailyReminder(hour: number, minute = 0): Promise<boolean> {
  try {
    await Notifications.cancelAllScheduledNotificationsAsync();
    await Notifications.scheduleNotificationAsync({
      content: {
        title: '🧠 Brain Cortex',
        body: "Time for today's brain workout — keep your streak alive!",
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DAILY,
        hour,
        minute,
      },
    });
    return true;
  } catch {
    return false;
  }
}

export async function cancelDailyReminder(): Promise<void> {
  try {
    await Notifications.cancelAllScheduledNotificationsAsync();
  } catch {
    // ignore — not available (e.g. Expo Go limitations)
  }
}
