import React, { useRef } from 'react';
import { View, StyleSheet, ViewStyle, Animated } from 'react-native';
import { timing, spring } from '../utils/motion';
import { Colors, Radius, Spacing, Shadow } from '../constants/theme';

interface Props {
  children: React.ReactNode;
  style?: ViewStyle;
  variant?: 'default' | 'elevated' | 'tinted';
  padding?: 'none' | 'sm' | 'md' | 'lg';
  animated?: boolean;
  animationDelay?: number;
}

export default function Card({
  children,
  style,
  variant = 'default',
  padding = 'md',
  animated = false,
  animationDelay = 0,
}: Props) {
  const scaleAnim = useRef(new Animated.Value(animated ? 0.92 : 1)).current;
  const opacityAnim = useRef(new Animated.Value(animated ? 0 : 1)).current;

  React.useEffect(() => {
    if (!animated) return;
    const timer = setTimeout(() => {
      Animated.parallel([
        spring(scaleAnim, { toValue: 1, tension: 100, friction: 10, useNativeDriver: true }),
        timing(opacityAnim, { toValue: 1, duration: 350, useNativeDriver: true }),
      ]).start();
    }, animationDelay);
    return () => clearTimeout(timer);
  }, [animated, animationDelay]);

  const Container = animated ? Animated.View : View;
  const animStyle = animated
    ? { opacity: opacityAnim as unknown as number, transform: [{ scale: scaleAnim as unknown as number }] }
    : {};

  return (
    <Container
      style={[
        styles.base,
        styles[`variant_${variant}`],
        padding !== 'none' && styles[`padding_${padding}`],
        animStyle,
        style,
      ]}
    >
      {children}
    </Container>
  );
}

const styles = StyleSheet.create({
  base: {
    borderRadius: Radius.lg,
    overflow: 'hidden',
  },
  variant_default: {
    backgroundColor: Colors.surface,
    ...Shadow.sm,
  },
  variant_elevated: {
    backgroundColor: Colors.surface,
    ...Shadow.md,
  },
  variant_tinted: {
    backgroundColor: Colors.primaryLight,
  },
  padding_sm: { padding: Spacing.sm },
  padding_md: { padding: Spacing.md },
  padding_lg: { padding: Spacing.lg },
});
