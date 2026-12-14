import { useEffect, useState } from 'react';
import { BackHandler, Platform, StyleSheet, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LanguageButton } from '../components/LanguageButton';
import { ForgotPasswordScreen } from './ForgotPasswordScreen';
import { SignInScreen } from './SignInScreen';
import { SignUpScreen } from './SignUpScreen';

// All that can be seen without being signed in: signing in, creating an account and resetting a password
export function AuthGate() {
  const [screen, setScreen] = useState<'signin' | 'signup' | 'forgot'>('signin');

  // The phone's back button returns to sign in, and leaves the app from there
  useEffect(() => {
    if (Platform.OS === 'web' || screen === 'signin') return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      setScreen('signin');
      return true;
    });
    return () => subscription.remove();
  }, [screen]);

  return (
    <SafeAreaView style={styles.page}>
      <StatusBar style="dark" />
      <View style={styles.language}><LanguageButton /></View>
      {screen === 'signin' ? (
        <SignInScreen onSwitchToSignUp={() => setScreen('signup')} onForgotPassword={() => setScreen('forgot')} />
      ) : screen === 'signup' ? (
        <SignUpScreen onSwitchToSignIn={() => setScreen('signin')} />
      ) : (
        <ForgotPasswordScreen onBackToSignIn={() => setScreen('signin')} />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  page: { backgroundColor: '#FFFFFF', flex: 1 },
  // White on white needs an edge, unlike in the shop's yellow header
  language: { alignSelf: 'flex-end', borderColor: '#E7E9EE', borderRadius: 11, borderWidth: 1, marginRight: 16, marginTop: 12 },
});
