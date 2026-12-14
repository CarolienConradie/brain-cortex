import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Colors, FontSize, FontWeight, Spacing, Radius } from '../constants/theme';
import { captureError } from '../services/sentry';

interface Props {
  children: React.ReactNode;
}

interface State {
  hasError: boolean;
  message?: string;
}

/**
 * Catches render-time crashes so one broken screen doesn't white-screen the
 * whole app. Progress is persisted locally, so "Try again" usually recovers.
 */
export default class ErrorBoundary extends React.Component<Props, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(error: unknown): State {
    return { hasError: true, message: error instanceof Error ? error.message : String(error) };
  }

  componentDidCatch(error: unknown, info: React.ErrorInfo) {
    if (__DEV__) console.error('[ErrorBoundary]', error);
    captureError(error, { componentStack: info.componentStack });
  }

  handleReset = () => this.setState({ hasError: false, message: undefined });

  render() {
    if (!this.state.hasError) return this.props.children;

    return (
      <View style={styles.container}>
        <Text style={styles.emoji}>🧠</Text>
        <Text style={styles.title}>Something went wrong</Text>
        <Text style={styles.body}>
          The app hit an unexpected error. Your progress is saved, so give it another go.
        </Text>
        {__DEV__ && this.state.message ? (
          <Text style={styles.detail}>{this.state.message}</Text>
        ) : null}
        <TouchableOpacity style={styles.btn} onPress={this.handleReset}
        accessibilityRole="button"
        accessibilityLabel="Try again" activeOpacity={0.85}>
          <Text style={styles.btnText}>Try again</Text>
        </TouchableOpacity>
      </View>
    );
  }
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.xl,
    gap: Spacing.sm,
  },
  emoji: { fontSize: 56, marginBottom: Spacing.sm },
  title: { fontSize: FontSize.xxl, fontWeight: FontWeight.extrabold, color: Colors.text },
  body: { fontSize: FontSize.md, color: Colors.textSecondary, textAlign: 'center', lineHeight: 22 },
  detail: {
    fontSize: FontSize.xs,
    color: Colors.errorText,
    textAlign: 'center',
    marginTop: Spacing.sm,
    fontFamily: 'System',
  },
  btn: {
    marginTop: Spacing.lg,
    backgroundColor: Colors.primary,
    paddingHorizontal: Spacing.xl,
    paddingVertical: 14,
    borderRadius: Radius.full,
  },
  btnText: { fontSize: FontSize.md, fontWeight: FontWeight.bold, color: Colors.white },
});
