import { useEffect } from 'react';
import { Platform } from 'react-native';
import { useSettingsStore } from '../store/settingsStore';
import { useProgressStore } from '../store/progressStore';
import { suggestReminderHour } from '../utils/analyticsHelpers';
import { initNotifications, scheduleDailyReminder } from '../services/notifications';

/**
 * Reconciles the OS notification schedule with the user's reminder setting on
 * every app launch. The toggle in Profile schedules immediately, but a schedule
 * can be lost (reinstall, OS housekeeping) — re-applying it here ensures the
 * daily reminder actually fires. No-op on web.
 */
export function useDailyReminder() {
  useEffect(() => {
    if (Platform.OS === 'web') return;
    const { reminderEnabled, reminderHour } = useSettingsStore.getState();
    if (!reminderEnabled) return;
    const hour = reminderHour ?? suggestReminderHour(useProgressStore.getState().sessionHistory);
    (async () => {
      await initNotifications();
      await scheduleDailyReminder(hour);
    })();
  }, []);
}
