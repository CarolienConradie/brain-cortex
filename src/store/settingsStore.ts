import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * Device-local app settings (not synced — notification scheduling is per-device).
 */
interface SettingsState {
  reminderEnabled: boolean;
  reminderHour: number | null; // null → use the learned/suggested hour
  setReminderEnabled: (enabled: boolean) => void;
  setReminderHour: (hour: number) => void;
}

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
      reminderEnabled: false,
      reminderHour: null,
      setReminderEnabled: (enabled) => set({ reminderEnabled: enabled }),
      setReminderHour: (hour) => set({ reminderHour: hour }),
    }),
    {
      name: 'settings-store',
      storage: createJSONStorage(() => AsyncStorage),
    }
  )
);
