import React, { useRef, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Animated,
  ScrollView,
} from 'react-native';
import { timing, spring } from '../utils/motion';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { AuthStackParamList } from '../types';
import { Colors, FontSize, FontWeight, Spacing, Radius } from '../constants/theme';
import PrimaryButton from '../components/PrimaryButton';
import { useAuthStore } from '../store/authStore';
import { preloadSounds } from '../utils/sound';
import { INVITE_ONLY_MESSAGE } from '../config/appMode';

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
    preloadSounds();
    Animated.parallel([
      timing(fadeAnim, { toValue: 1, duration: 700, useNativeDriver: true }),
      spring(slideAnim, {
        toValue: 0,
        tension: 60,
        friction: 12,
        useNativeDriver: true,
      }),
    ]).start();
  }, []);

  return (
    // The whole screen is now scrollable. On taller phones it lays out exactly
    // like before (hero up top, sticky-feeling actions at the bottom thanks to
    // `marginTop: auto`). On short viewports (web preview, smaller devices,
    // landscape) the user can now actually reach the "Continue as demo" button
    // by scrolling, which previously fell off the bottom with no scroll.
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator={false}
      bounces
    >
        <View style={styles.heroSection}>
          <Animated.View style={[styles.heroVisual, { transform: [{ scale: fadeAnim }] }]}>
            <Text style={styles.heroEmoji}>🧠</Text>
            <View style={styles.orbitDot1} />
            <View style={styles.orbitDot2} />
            <View style={styles.orbitDot3} />
          </Animated.View>
        </View>

      <Animated.View
        style={[
          styles.content,
          { opacity: fadeAnim, transform: [{ translateY: slideAnim }] },
        ]}
      >
        <Text style={styles.headline}>Train your{'\n'}brain daily.</Text>
        <Text style={styles.subheadline}>
          Quick daily exercises that sharpen your mental speed, memory, and focus, in about 10 minutes a day.
        </Text>

        <Animated.View style={[styles.featuresRow, { opacity: fadeAnim, transform: [{ translateY: slideAnim }] }]}>
          {FEATURES.map((f) => (
            <View key={f.label} style={styles.featureChip}>
              <Text style={styles.featureIcon}>{f.icon}</Text>
              <Text style={styles.featureLabel}>{f.label}</Text>
            </View>
          ))}
        </Animated.View>

        <View style={styles.actions}>
          {/* Invite-only: there is no sign-up, so the first action is
              signing in to an account that was created for you. */}
          <PrimaryButton
            label="Sign in"
            onPress={() => navigation.navigate('Login')}
            variant="primary"
          />
          <Text style={styles.inviteOnly}>{INVITE_ONLY_MESSAGE}</Text>
          <PrimaryButton
            label="Continue as demo"
            onPress={loginAsDemo}
            variant="ghost"
            style={{ marginTop: Spacing.xs }}
          />
        </View>
      </Animated.View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  // `flexGrow: 1` lets the page fill the screen when there's room, but allow
  // overflow scroll when there isn't, that's what was missing.
  scrollContent: { flexGrow: 1 },
  heroSection: {
    // Keep the hero generous on tall phones but cap it on short screens so
    // the buttons stay reachable above the fold most of the time.
    minHeight: 320,
    flexGrow: 1,
    flexShrink: 1,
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
    // No longer `flex: 1`, inside a ScrollView that fights with `flexGrow`
    // on the contentContainer. Instead we let content size to itself and
    // grow vertically with its padding.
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
  // `marginTop: auto` no longer applies inside a ScrollView (the parent isn't
  // flex). A top margin instead gives visual breathing room above the actions.
  actions: { marginTop: Spacing.md },
  inviteOnly: {
    fontSize: FontSize.sm,
    color: Colors.textSecondary,
    lineHeight: 19,
    textAlign: 'center',
    marginTop: Spacing.sm,
  },
});
