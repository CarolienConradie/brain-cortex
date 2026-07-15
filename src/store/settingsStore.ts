import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { setSoundEnabled as setSoundUtilEnabled } from '../utils/sound';
import { setHapticsEnabled as setHapticsUtilEnabled } from '../utils/haptics';

interface SettingsState {
  reminderEnabled: boolean;
  reminderHour: number | null;
  soundEnabled: boolean;
  hapticsEnabled: boolean;
  setReminderEnabled: (enabled: boolean) => void;
  setReminderHour: (hour: number) => void;
  setSoundEnabled: (enabled: boolean) => void;
  setHapticsEnabled: (enabled: boolean) => void;
}

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
      reminderEnabled: false,
      reminderHour: null,
      soundEnabled: true,
      hapticsEnabled: true,
      setReminderEnabled: (enabled) => set({ reminderEnabled: enabled }),
      setReminderHour: (hour) => set({ reminderHour: hour }),
      setSoundEnabled: (enabled) => {
        setSoundUtilEnabled(enabled);
        set({ soundEnabled: enabled });
      },
      setHapticsEnabled: (enabled) => {
        setHapticsUtilEnabled(enabled);
        set({ hapticsEnabled: enabled });
      },
    }),
    {
      name: 'settings-store',
      storage: createJSONStorage(() => AsyncStorage),
      onRehydrateStorage: () => {
        return (state, error) => {
          if (state && !error) {
            setSoundUtilEnabled(state.soundEnabled);
            setHapticsUtilEnabled(state.hapticsEnabled);
          }
        };
      },
    }
  )
);
