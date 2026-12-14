import React, { useRef, useCallback } from 'react';
import {
  TouchableOpacity,
  Text,
  StyleSheet,
  ActivityIndicator,
  Animated,
  ViewStyle,
  TextStyle,
} from 'react-native';
import { spring } from '../utils/motion';
import { Colors, Radius, FontSize, FontWeight, Spacing } from '../constants/theme';
import { playSound } from '../utils/sound';

interface Props {
  label: string;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
  variant?: 'primary' | 'secondary' | 'ghost';
  size?: 'sm' | 'md' | 'lg';
  style?: ViewStyle;
  textStyle?: TextStyle;
  sound?: boolean;
}

export default function PrimaryButton({
  label,
  onPress,
  loading = false,
  disabled = false,
  variant = 'primary',
  size = 'lg',
  style,
  textStyle,
  sound = true,
}: Props) {
  const isDisabled = disabled || loading;
  const scaleAnim = useRef(new Animated.Value(1)).current;

  const handlePress = useCallback(() => {
    if (sound) playSound('tap');
    onPress();
  }, [sound, onPress]);

  const handlePressIn = useCallback(() => {
    spring(scaleAnim, { toValue: 0.95, tension: 150, friction: 6, useNativeDriver: true }).start();
  }, []);

  const handlePressOut = useCallback(() => {
    spring(scaleAnim, { toValue: 1, tension: 150, friction: 6, useNativeDriver: true }).start();
  }, []);

  return (
    <Animated.View style={{ transform: [{ scale: scaleAnim }] }}>
      <TouchableOpacity
        onPress={handlePress}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        disabled={isDisabled}
        activeOpacity={0.75}
        accessibilityRole="button"
        accessibilityLabel={label}
        // Announce *why* it can't be pressed, not just that it can't.
        accessibilityState={{ disabled: isDisabled, busy: loading }}
        style={[
          styles.base,
          styles[`size_${size}`],
          styles[`variant_${variant}`],
          isDisabled && styles.disabled,
          style,
        ]}
      >
        {loading ? (
          <ActivityIndicator
            color={variant === 'primary' ? Colors.white : Colors.primaryText}
            size="small"
          />
        ) : (
          <Text
            style={[
              styles.label,
              styles[`labelVariant_${variant}`],
              styles[`labelSize_${size}`],
              textStyle,
            ]}
          >
            {label}
          </Text>
        )}
      </TouchableOpacity>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  base: {
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.full,
  },
  size_sm: { paddingVertical: Spacing.sm, paddingHorizontal: Spacing.md },
  size_md: { paddingVertical: 12, paddingHorizontal: Spacing.lg },
  size_lg: { paddingVertical: 16, paddingHorizontal: Spacing.xl },
  variant_primary: { backgroundColor: Colors.primary },
  variant_secondary: {
    backgroundColor: Colors.primaryLight,
  },
  variant_ghost: {
    backgroundColor: 'transparent',
    borderWidth: 1.5,
    borderColor: Colors.border,
  },
  disabled: { opacity: 0.5 },
  label: { fontWeight: FontWeight.semibold },
  labelSize_sm: { fontSize: FontSize.sm },
  labelSize_md: { fontSize: FontSize.md },
  labelSize_lg: { fontSize: FontSize.md },
  labelVariant_primary: { color: Colors.white },
  labelVariant_secondary: { color: Colors.primaryText },
  labelVariant_ghost: { color: Colors.textSecondary },
});
