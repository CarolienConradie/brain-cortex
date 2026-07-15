import { useRef, useEffect } from 'react';
import { Animated, ViewStyle } from 'react-native';

export function useEntranceAnimation(delay = 0, slideDistance = 24) {
  const opacity = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(slideDistance)).current;

  useEffect(() => {
    const timer = setTimeout(() => {
      Animated.parallel([
        Animated.timing(opacity, { toValue: 1, duration: 400, useNativeDriver: true }),
        Animated.spring(translateY, {
          toValue: 0,
          tension: 80,
          friction: 12,
          useNativeDriver: true,
        }),
      ]).start();
    }, delay);
    return () => clearTimeout(timer);
  }, [delay]);

  const style: Animated.WithAnimatedObject<ViewStyle> = {
    opacity: opacity as unknown as number,
    transform: [{ translateY: translateY as unknown as number }],
  };

  return style;
}

export function useScaleInAnimation(delay = 0) {
  const scale = useRef(new Animated.Value(0.8)).current;
  const opacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const timer = setTimeout(() => {
      Animated.parallel([
        Animated.spring(scale, { toValue: 1, tension: 100, friction: 10, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 1, duration: 300, useNativeDriver: true }),
      ]).start();
    }, delay);
    return () => clearTimeout(timer);
  }, [delay]);

  const style: Animated.WithAnimatedObject<ViewStyle> = {
    opacity: opacity as unknown as number,
    transform: [{ scale: scale as unknown as number }],
  };

  return style;
}

export function useBounceAnimation(trigger: unknown, amplitude = 1.15) {
  const scale = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    Animated.sequence([
      Animated.spring(scale, { toValue: amplitude, tension: 150, friction: 4, useNativeDriver: true }),
      Animated.spring(scale, { toValue: 1, tension: 150, friction: 6, useNativeDriver: true }),
    ]).start();
  }, [trigger]);

  const style: Animated.WithAnimatedObject<ViewStyle> = {
    transform: [{ scale: scale as unknown as number }],
  };

  return style;
}

export function usePulseAnimation(interval = 2000) {
  const opacity = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    const anim = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, { toValue: 0.5, duration: interval / 2, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 1, duration: interval / 2, useNativeDriver: true }),
      ]),
    );
    anim.start();
    return () => anim.stop();
  }, [interval]);

  const style: Animated.WithAnimatedObject<ViewStyle> = {
    opacity: opacity as unknown as number,
  };

  return style;
}

export function useShakeAnimation(trigger: unknown) {
  const translateX = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!trigger) return;
    Animated.sequence([
      Animated.timing(translateX, { toValue: -6, duration: 50, useNativeDriver: true }),
      Animated.timing(translateX, { toValue: 6, duration: 50, useNativeDriver: true }),
      Animated.timing(translateX, { toValue: -4, duration: 50, useNativeDriver: true }),
      Animated.timing(translateX, { toValue: 4, duration: 50, useNativeDriver: true }),
      Animated.timing(translateX, { toValue: 0, duration: 50, useNativeDriver: true }),
    ]).start();
  }, [trigger]);

  const style: Animated.WithAnimatedObject<ViewStyle> = {
    transform: [{ translateX: translateX as unknown as number }],
  };

  return style;
}

export function staggeredEntrances(count: number, baseDelay = 100, staggerMs = 80) {
  return Array.from({ length: count }, (_, i) => baseDelay + i * staggerMs);
}

export function createPressAnimation(anim: Animated.Value) {
  return {
    onPressIn: () => {
      Animated.spring(anim, { toValue: 0.95, tension: 150, friction: 6, useNativeDriver: true }).start();
    },
    onPressOut: () => {
      Animated.spring(anim, { toValue: 1, tension: 150, friction: 6, useNativeDriver: true }).start();
    },
    style: { transform: [{ scale: anim }] },
  };
}
