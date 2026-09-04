import React, { useEffect } from 'react';
import {
  TouchableOpacity,
  Text,
  View,
  ActivityIndicator,
  StyleSheet,
} from 'react-native';
import * as Google from 'expo-auth-session/providers/google';
import * as WebBrowser from 'expo-web-browser';
import { Colors, FontSize, FontWeight, Radius, Shadow, Spacing } from '../constants/theme';
import { useAuthStore } from '../store/authStore';

// Required for Expo's OAuth redirect handling
WebBrowser.maybeCompleteAuthSession();
// ── Fill in your Web Client ID from Firebase Console
// Firebase Console → Authentication → Sign-in method → Google → Web SDK configuration
const WEB_CLIENT_ID = '36405048033-rae8qu75lu9vdbjna3020kvsr4bt9kq7.apps.googleusercontent.com';

interface Props {
  onError?: (message: string) => void;
}

export default function GoogleSignInButton({ onError }: Props) {
  const loginWithGoogle = useAuthStore((s) => s.loginWithGoogle);
  const isLoading = useAuthStore((s) => s.isLoading);

  // expo-auth-session v7 uses platform-specific IDs (iosClientId/androidClientId).
  // In Expo Go there are no native OAuth clients, so we pass webClientId as the
  // generic `clientId` fallback — the provider uses it when the platform-specific
  // one isn't set. For production builds, add iosClientId / androidClientId here.
  const [request, response, promptAsync] = Google.useAuthRequest({
    clientId: WEB_CLIENT_ID,
    webClientId: WEB_CLIENT_ID,
  });

  useEffect(() => {
    if (response?.type === 'success') {
      const idToken = response.params.id_token;
      if (idToken) {
        loginWithGoogle(idToken).catch((err) => {
          onError?.(err?.message ?? 'Google sign-in failed.');
        });
      } else {
        onError?.('Google sign-in did not return a token.');
      }
    } else if (response?.type === 'error') {
      onError?.(response.error?.message ?? 'Google sign-in failed.');
    }
  }, [response]);

  return (
    <TouchableOpacity
      style={[styles.button, (!request || isLoading) && styles.buttonDisabled]}
      onPress={() => promptAsync()}
      accessibilityRole="button"
      accessibilityLabel="Sign in with Google"
      accessibilityState={{ disabled: !request || isLoading, busy: isLoading }}
      disabled={!request || isLoading}
      activeOpacity={0.75}
    >
      {isLoading ? (
        <ActivityIndicator size="small" color={Colors.textSecondary} />
      ) : (
        <View style={styles.inner}>
          <Text style={styles.googleLogo}>G</Text>
          <Text style={styles.label}>Continue with Google</Text>
        </View>
      )}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  button: {
    height: 52,
    borderRadius: Radius.md,
    backgroundColor: Colors.surface,
    borderWidth: 1.5,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    ...Shadow.sm,
  },
  buttonDisabled: { opacity: 0.55 },
  inner: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  googleLogo: {
    fontSize: 18,
    fontWeight: FontWeight.bold,
    color: '#4285F4',
    width: 22,
    textAlign: 'center',
  },
  label: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.semibold,
    color: Colors.text,
  },
});
