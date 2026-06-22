import React, { useRef, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Animated,
} from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { AuthStackParamList } from '../types';
import { Colors, FontSize, FontWeight, Spacing, Radius } from '../constants/theme';
import PrimaryButton from '../components/PrimaryButton';
import { useAuthStore } from '../store/authStore';

type Props = NativeStackScreenProps<AuthStackParamList, 'Welcome'>;

const FEATURES = [
  { icon: '🎯', label: 'Daily Challenges' },
  { icon: '📈', label: 'Track Progress' },
  { icon: '🏆', label: 'Earn Rewards' },
];

export default function WelcomeScreen({ navigation }: Props) {
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(30)).current;
  const loginAsDemo = useAuthStore((s) => s.loginAsDemo);

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fadeAnim, { toValue: 1, duration: 700, useNativeDriver: true }),
      Animated.spring(slideAnim, {
        toValue: 0,
        tension: 60,
        friction: 12,
        useNativeDriver: true,
      }),
    ]).start();
  }, []);

  return (
    <View style={styles.container}>
      <View style={styles.heroSection}>
        <View style={styles.heroVisual}>
          <Text style={styles.heroEmoji}>🧠</Text>
          <View style={styles.orbitDot1} />
          <View style={styles.orbitDot2} />
          <View style={styles.orbitDot3} />
        </View>
      </View>

      <Animated.View
        style={[
          styles.content,
          { opacity: fadeAnim, transform: [{ translateY: slideAnim }] },
        ]}
      >
        <Text style={styles.headline}>Train your{'\n'}brain daily.</Text>
        <Text style={styles.subheadline}>
          Quick daily exercises that sharpen your mental speed, memory, and focus — just 10 minutes a day.
        </Text>

        <View style={styles.featuresRow}>
          {FEATURES.map((f) => (
            <View key={f.label} style={styles.featureChip}>
              <Text style={styles.featureIcon}>{f.icon}</Text>
              <Text style={styles.featureLabel}>{f.label}</Text>
            </View>
          ))}
        </View>

        <View style={styles.actions}>
          <PrimaryButton
            label="Get Started"
            onPress={() => navigation.navigate('Signup')}
            variant="primary"
          />
          <PrimaryButton
            label="I already have an account"
            onPress={() => navigation.navigate('Login')}
            variant="ghost"
            style={{ marginTop: Spacing.sm }}
          />
          <PrimaryButton
            label="Continue as demo"
            onPress={loginAsDemo}
            variant="ghost"
            style={{ marginTop: Spacing.xs }}
          />
        </View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  heroSection: {
    flex: 1,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    borderBottomLeftRadius: 40,
    borderBottomRightRadius: 40,
    overflow: 'hidden',
  },
  heroVisual: {
    width: 160,
    height: 160,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroEmoji: { fontSize: 80 },
  orbitDot1: {
    position: 'absolute',
    top: 8,
    right: 12,
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: 'rgba(255,255,255,0.4)',
  },
  orbitDot2: {
    position: 'absolute',
    bottom: 20,
    left: 4,
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: 'rgba(255,255,255,0.25)',
  },
  orbitDot3: {
    position: 'absolute',
    bottom: 10,
    right: 24,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: 'rgba(255,255,255,0.3)',
  },
  content: {
    flex: 1,
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.xl,
    paddingBottom: Spacing.xl,
  },
  headline: {
    fontSize: FontSize.display,
    fontWeight: FontWeight.extrabold,
    color: Colors.text,
    letterSpacing: -1,
    lineHeight: 44,
    marginBottom: Spacing.md,
  },
  subheadline: {
    fontSize: FontSize.md,
    color: Colors.textSecondary,
    lineHeight: 22,
    marginBottom: Spacing.lg,
  },
  featuresRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
    marginBottom: Spacing.xl,
    flexWrap: 'wrap',
  },
  featureChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: Colors.surface,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: Radius.full,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  featureIcon: { fontSize: 14 },
  featureLabel: {
    fontSize: FontSize.sm,
    fontWeight: FontWeight.medium,
    color: Colors.textSecondary,
  },
  actions: { marginTop: 'auto' as any },
});
