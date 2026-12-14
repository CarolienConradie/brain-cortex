import React, { useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  Animated,
  TouchableOpacity,
  TouchableWithoutFeedback,
} from 'react-native';
import { timing, spring } from '../utils/motion';
import { Colors, FontSize, FontWeight, Spacing, Radius, Shadow } from '../constants/theme';

/**
 * A confirmation dialog that works on every platform the app ships to.
 *
 * React Native's `Alert.alert` is a no-op on react-native-web, its entire
 * implementation is `static alert() {}`. Since this app has a web build and a
 * `deploy:web` script, every Alert-gated action silently did nothing there:
 * you tapped Sign Out on the web build and the app simply ignored you, with
 * no dialog and no error.
 *
 * Rendering our own modal removes the platform difference entirely, and gets
 * the confirmation properly labelled for screen readers into the bargain.
 */

export interface ConfirmModalProps {
  visible: boolean;
  title: string;
  message: string;
  /** Label for the action that goes ahead. */
  confirmLabel: string;
  /** Label for the way out. Defaults to "Cancel". */
  cancelLabel?: string;
  /** Style the confirm button as destructive. */
  destructive?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export default function ConfirmModal({
  visible,
  title,
  message,
  confirmLabel,
  cancelLabel = 'Cancel',
  destructive = false,
  onConfirm,
  onCancel,
}: ConfirmModalProps) {
  const scale = useRef(new Animated.Value(0.85)).current;
  const opacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (visible) {
      Animated.parallel([
        spring(scale, { toValue: 1, tension: 110, friction: 10, useNativeDriver: true }),
        timing(opacity, { toValue: 1, duration: 180, useNativeDriver: true }),
      ]).start();
    } else {
      scale.setValue(0.85);
      opacity.setValue(0);
    }
  }, [visible, scale, opacity]);

  return (
    <Modal visible={visible} transparent animationType="none" statusBarTranslucent onRequestClose={onCancel}>
      {/* Tapping the backdrop cancels, the safe outcome, never the action. */}
      <TouchableWithoutFeedback onPress={onCancel} accessible={false}>
        <View style={styles.overlay}>
          <TouchableWithoutFeedback accessible={false}>
            <Animated.View
              style={[styles.card, { opacity, transform: [{ scale }] }]}
              accessibilityViewIsModal
              accessibilityRole="alert"
            >
              <Text style={styles.title}>{title}</Text>
              <Text style={styles.message}>{message}</Text>
              <View style={styles.row}>
                <TouchableOpacity
                  style={[styles.btn, styles.btnCancel]}
                  onPress={onCancel}
                  activeOpacity={0.8}
                  accessibilityRole="button"
                  accessibilityLabel={cancelLabel}
                >
                  <Text style={styles.btnCancelText}>{cancelLabel}</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.btn, destructive ? styles.btnDanger : styles.btnConfirm]}
                  onPress={onConfirm}
                  activeOpacity={0.8}
                  accessibilityRole="button"
                  accessibilityLabel={confirmLabel}
                >
                  <Text style={styles.btnConfirmText}>{confirmLabel}</Text>
                </TouchableOpacity>
              </View>
            </Animated.View>
          </TouchableWithoutFeedback>
        </View>
      </TouchableWithoutFeedback>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: Colors.overlay,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.lg,
  },
  card: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: Colors.surface,
    borderRadius: Radius.xl,
    padding: Spacing.lg,
    gap: Spacing.sm,
    ...Shadow.lg,
  },
  title: { fontSize: FontSize.xl, fontWeight: FontWeight.bold, color: Colors.text },
  message: { fontSize: FontSize.md, color: Colors.textSecondary, lineHeight: 21 },
  row: { flexDirection: 'row', gap: Spacing.sm, marginTop: Spacing.sm },
  btn: { flex: 1, paddingVertical: Spacing.sm + 2, borderRadius: Radius.full, alignItems: 'center' },
  btnCancel: { backgroundColor: Colors.surfaceAlt },
  btnCancelText: { fontSize: FontSize.md, fontWeight: FontWeight.bold, color: Colors.textSecondary },
  btnConfirm: { backgroundColor: Colors.primary },
  btnDanger: { backgroundColor: Colors.errorStrong },
  btnConfirmText: { fontSize: FontSize.md, fontWeight: FontWeight.bold, color: Colors.white },
});
