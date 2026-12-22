import React, { useRef, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  Animated,
  TouchableOpacity,
  TouchableWithoutFeedback,
} from 'react-native';
import { timing, spring } from '../../../utils/motion';
import { Colors, FontSize, FontWeight, Spacing, Radius, Shadow } from '../../../constants/theme';

interface Props {
  visible: boolean;
  onKeepGoing: () => void;
  onQuit: () => void;
}

export default function QuitModal({ visible, onKeepGoing, onQuit }: Props) {
  const scaleAnim = useRef(new Animated.Value(0.8)).current;
  const opacityAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (visible) {
      Animated.parallel([
        spring(scaleAnim, { toValue: 1, tension: 100, friction: 10, useNativeDriver: true }),
        timing(opacityAnim, { toValue: 1, duration: 200, useNativeDriver: true }),
      ]).start();
    } else {
      scaleAnim.setValue(0.8);
      opacityAnim.setValue(0);
    }
  }, [visible]);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      statusBarTranslucent
      onRequestClose={onKeepGoing}
    >
      {/* Not accessible themselves: iOS would read the dialog as one item, and
          VoiceOver couldn't reach the buttons inside. */}
      <TouchableWithoutFeedback onPress={onKeepGoing} accessible={false}>
        <View style={styles.overlay}>
          <TouchableWithoutFeedback accessible={false}>
            <Animated.View
              style={[
                styles.dialog,
                { opacity: opacityAnim, transform: [{ scale: scaleAnim }] },
              ]}
              accessibilityRole="alert"
            >
              <Text style={styles.emoji}>🧠</Text>
              <Text style={styles.title}>Leave exercise?</Text>
              <Text style={styles.message}>
                Your progress for this session will be lost.
              </Text>
              <View style={styles.buttons}>
                <TouchableOpacity
                  style={[styles.btn, styles.btnSecondary]}
                  onPress={onKeepGoing}
                  activeOpacity={0.8}
                  accessibilityRole="button"
                  accessibilityLabel="Keep going with this session"
                >
                  <Text style={[styles.btnText, styles.btnSecondaryText]}>Keep Going</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.btn, styles.btnDanger]}
                  onPress={onQuit}
                  activeOpacity={0.8}
                  accessibilityRole="button"
                  accessibilityLabel="Quit the session and lose this progress"
                >
                  <Text style={[styles.btnText, styles.btnDangerText]}>Quit</Text>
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
    backgroundColor: 'rgba(0,0,0,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.xl,
  },
  dialog: {
    width: '100%',
    maxWidth: 320,
    backgroundColor: Colors.surface,
    borderRadius: Radius.xl,
    padding: Spacing.xl,
    alignItems: 'center',
    gap: Spacing.sm,
    ...Shadow.lg,
  },
  emoji: { fontSize: 44, marginBottom: Spacing.sm },
  title: {
    fontSize: FontSize.xl,
    fontWeight: FontWeight.extrabold,
    color: Colors.text,
    textAlign: 'center',
  },
  message: {
    fontSize: FontSize.md,
    color: Colors.textSecondary,
    textAlign: 'center',
    lineHeight: 22,
    marginBottom: Spacing.sm,
  },
  buttons: {
    flexDirection: 'row',
    gap: Spacing.sm,
    width: '100%',
  },
  btn: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnSecondary: {
    backgroundColor: Colors.surfaceAlt,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  btnSecondaryText: {
    color: Colors.text,
    fontWeight: FontWeight.semibold,
  },
  btnDanger: {
    backgroundColor: Colors.errorStrong,
  },
  btnDangerText: {
    color: Colors.white,
    fontWeight: FontWeight.bold,
  },
  btnText: {
    fontSize: FontSize.md,
  },
});
