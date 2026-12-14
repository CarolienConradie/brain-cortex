import { AccessibilityInfo, Animated } from 'react-native';

let reduceMotion = false;

/**
 * Reads the OS "Reduce Motion" setting (prefers-reduced-motion on web) and
 * keeps it current. `src/Bootstrap.tsx` awaits this before the app loads, so
 * the first screen already knows.
 */
export async function initReducedMotion(): Promise<void> {
  try {
    reduceMotion = await AccessibilityInfo.isReduceMotionEnabled();
  } catch {
    reduceMotion = false;
  }
  AccessibilityInfo.addEventListener('reduceMotionChanged', (enabled) => {
    reduceMotion = enabled;
  });
}

export function prefersReducedMotion(): boolean {
  return reduceMotion;
}

/** `Animated.timing` that jumps straight to its end value under Reduce Motion. */
export function timing(
  value: Animated.Value,
  config: Animated.TimingAnimationConfig,
): Animated.CompositeAnimation {
  return Animated.timing(value, reduceMotion ? { ...config, duration: 0, delay: 0 } : config);
}

/** `Animated.spring` that jumps straight to its end value under Reduce Motion. */
export function spring(
  value: Animated.Value,
  config: Animated.SpringAnimationConfig,
): Animated.CompositeAnimation {
  if (!reduceMotion) return Animated.spring(value, config);
  return Animated.timing(value, {
    toValue: config.toValue as Animated.TimingAnimationConfig['toValue'],
    duration: 0,
    useNativeDriver: config.useNativeDriver,
  });
}
