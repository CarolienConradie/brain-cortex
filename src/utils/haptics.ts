import { Platform } from 'react-native';
import * as Haptics from 'expo-haptics';

let enabled = Platform.OS !== 'web';

export function setHapticsEnabled(value: boolean) {
  enabled = value;
}

export function isHapticsEnabled() {
  return enabled;
}

export function hapticSuccess() {
  if (enabled) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
}

export function hapticError() {
  if (enabled) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
}

export function hapticWarning() {
  if (enabled) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
}

export function hapticLight() {
  if (enabled) Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
}

export function hapticMedium() {
  if (enabled) Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
}

export function hapticHeavy() {
  if (enabled) Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
}

export function hapticSelection() {
  if (enabled) Haptics.selectionAsync();
}
