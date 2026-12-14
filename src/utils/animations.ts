import { useRef, useEffect } from 'react';
import { Animated, ViewStyle } from 'react-native';
import { timing, spring, prefersReducedMotion } from './motion';

/**
 * A short fade-and-rise for a screen's top blocks, staggered by `delay`. Its
 * job is to show the order the screen reads in (score first, then today's
 * work) on the screens people open every day. Under Reduce Motion the content
 * is simply there from the first frame.
 */
export function useEntranceAnimation(delay = 0, slideDistance = 24) {
  const still = prefersReducedMotion();
  const opacity = useRef(new Animated.Value(still ? 1 : 0)).current;
  const translateY = useRef(new Animated.Value(still ? 0 : slideDistance)).current;

  useEffect(() => {
    if (still) return;
    const timer = setTimeout(() => {
      Animated.parallel([
        timing(opacity, { toValue: 1, duration: 400, useNativeDriver: true }),
        spring(translateY, {
          toValue: 0,
          tension: 80,
          friction: 12,
          useNativeDriver: true,
        }),
      ]).start();
    }, delay);
    return () => clearTimeout(timer);
  }, [delay, still]);

  const style: Animated.WithAnimatedObject<ViewStyle> = {
    opacity: opacity as unknown as number,
    transform: [{ translateY: translateY as unknown as number }],
  };

  return style;
}
