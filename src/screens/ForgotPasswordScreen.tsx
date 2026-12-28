import React, { useEffect, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text, TextInput } from '../components/Typography';
import { api } from '../api';
import { AskShop } from '../components/AskShop';
import { askShopForPassword, hasShopPhone } from '../config/support';

const PASSWORD_MIN_LENGTH = 8;

type Props = {
  onBackToSignIn: () => void;
};

// Until the server can send SMS, customers are asked to contact the shop, which gives them a new password.
// With SMS there are two steps: enter the mobile number to get an SMS code, then enter the code with a new password.
// Afterwards the customer signs in again with the new password (every device is signed out).
export function ForgotPasswordScreen({ onBackToSignIn }: Props) {
  // null while the server is asked
  const [bySms, setBySms] = useState<boolean | null>(hasShopPhone ? null : true);
  const [step, setStep] = useState<'number' | 'code' | 'done'>('number');
  const [mobileNumber, setMobileNumber] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!hasShopPhone) return;
    let open = true;
    // Contacting the shop works even when the server can't be reached
    api.canResetBySms().catch(() => false).then((sms) => { if (open) setBySms(sms); });
    return () => { open = false; };
  }, []);

  const run = async (action: () => Promise<void>) => {
    setError('');
    setLoading(true);
    try {
      await action();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const sendCode = () => {
    const number = mobileNumber.trim();
    if (!/^\d{10}$/.test(number)) {
      setError('Please enter a valid 10-digit mobile number');
      return;
    }
    run(async () => {
      setNotice(await api.requestPasswordReset(number));
      setCode('');
      setStep('code');
    });
  };

  const resetPassword = () => {
    if (!/^\d{6}$/.test(code.trim())) {
      setError('Enter the 6-digit code from the SMS');
      return;
    }
    if (password.length < PASSWORD_MIN_LENGTH) {
      setError(`Password must be at least ${PASSWORD_MIN_LENGTH} characters`);
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match');
      return;
    }
    run(async () => {
      setNotice(await api.resetPassword(mobileNumber.trim(), code.trim(), password));
      setStep('done');
    });
  };

  if (!bySms) {
    return (
      <ScrollView style={styles.container} contentContainerStyle={styles.scrollContent}>
        {bySms === null ? <ActivityIndicator color="#173B2B" /> : (
          <>
            <View style={styles.header}>
              <Text style={styles.title}>Reset your password</Text>
              <Text style={styles.subtitle}>Call or WhatsApp us from your registered mobile number. We will check that it is you and give you a new password.</Text>
            </View>
            <View style={styles.form}><AskShop onWhatsApp={askShopForPassword} /></View>
          </>
        )}
        <Pressable onPress={onBackToSignIn} style={styles.linkRow}>
          <Text style={styles.mutedLink}>Back to sign in</Text>
        </Pressable>
      </ScrollView>
    );
  }

  return (
    <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
        <View style={styles.header}>
          <Text style={styles.title}>{step === 'done' ? 'Password changed' : 'Reset your password'}</Text>
          <Text style={styles.subtitle}>
            {step === 'number' && 'Enter your mobile number and we will text you a 6-digit code.'}
            {step === 'code' && `Enter the code sent to +91 ${mobileNumber.trim()} and choose a new password.`}
            {step === 'done' && 'You can now sign in with your new password.'}
          </Text>
        </View>

        <View style={styles.form}>
          {error ? <Text style={styles.error}>{error}</Text> : null}
          {notice && step === 'code' ? <Text style={styles.notice}>{notice}</Text> : null}

          {step === 'number' && (
            <>
              <View style={styles.inputGroup}>
                <Text style={styles.label}>Mobile Number</Text>
                <TextInput
                  style={styles.input}
                  value={mobileNumber}
                  onChangeText={setMobileNumber}
                  placeholder="Enter your 10-digit mobile number"
                  placeholderTextColor="#999"
                  keyboardType="phone-pad"
                  maxLength={10}
                />
              </View>
              <PrimaryButton label="Send code" loading={loading} onPress={sendCode} />
            </>
          )}

          {step === 'code' && (
            <>
              <View style={styles.inputGroup}>
                <Text style={styles.label}>6-digit code</Text>
                <TextInput
                  style={[styles.input, styles.codeInput]}
                  value={code}
                  onChangeText={(text) => setCode(text.replace(/\D/g, ''))}
                  placeholder="••••••"
                  placeholderTextColor="#BBB"
                  keyboardType="number-pad"
                  maxLength={6}
                  textContentType="oneTimeCode"
                  autoComplete="sms-otp"
                />
              </View>
              <View style={styles.inputGroup}>
                <Text style={styles.label}>New password</Text>
                <TextInput
                  style={styles.input}
                  value={password}
                  onChangeText={setPassword}
                  placeholder={`Min ${PASSWORD_MIN_LENGTH} characters`}
                  placeholderTextColor="#999"
                  secureTextEntry
                />
              </View>
              <View style={styles.inputGroup}>
                <Text style={styles.label}>Confirm new password</Text>
                <TextInput
                  style={styles.input}
                  value={confirmPassword}
                  onChangeText={setConfirmPassword}
                  placeholder="Type it again"
                  placeholderTextColor="#999"
                  secureTextEntry
                />
              </View>
              <PrimaryButton label="Change password" loading={loading} onPress={resetPassword} />
              <Pressable onPress={sendCode} disabled={loading} style={styles.linkRow}>
                <Text style={styles.link}>Didn't get it? Send a new code</Text>
              </Pressable>
            </>
          )}

          {step === 'done' && <PrimaryButton label="Back to sign in" loading={false} onPress={onBackToSignIn} />}

          {step !== 'done' && (
            <Pressable onPress={onBackToSignIn} style={styles.linkRow}>
              <Text style={styles.mutedLink}>Back to sign in</Text>
            </Pressable>
          )}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function PrimaryButton({ label, loading, onPress }: { label: string; loading: boolean; onPress: () => void }) {
  return (
    <Pressable style={[styles.button, loading && styles.buttonDisabled]} onPress={onPress} disabled={loading}>
      {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.buttonText}>{label}</Text>}
    </Pressable>
  );
}

// Matches the sign in screen
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FFFFFF' },
  scrollContent: { flexGrow: 1, justifyContent: 'center', padding: 24 },
  header: { alignItems: 'center', marginBottom: 32 },
  title: { color: '#173B2B', fontSize: 26, fontWeight: '700', marginBottom: 8 },
  subtitle: { color: '#738078', fontSize: 15, lineHeight: 22, textAlign: 'center' },
  form: { alignSelf: 'center', maxWidth: 400, width: '100%' },
  error: { backgroundColor: '#FFE5E5', borderRadius: 8, color: '#D94C34', marginBottom: 16, padding: 12, textAlign: 'center' },
  notice: { backgroundColor: '#E9F5EC', borderRadius: 8, color: '#1B7F3A', marginBottom: 16, padding: 12, textAlign: 'center' },
  inputGroup: { marginBottom: 16 },
  label: { color: '#173B2B', fontSize: 14, fontWeight: '600', marginBottom: 8 },
  input: { backgroundColor: '#FFFFFF', borderColor: '#E7E9EE', borderRadius: 12, borderWidth: 1, color: '#173B2B', fontSize: 16, padding: 14 },
  // Spaced-out digits read like a code
  codeInput: { fontSize: 22, letterSpacing: 8, textAlign: 'center' },
  button: { alignItems: 'center', backgroundColor: '#173B2B', borderRadius: 12, marginTop: 8, padding: 16 },
  buttonDisabled: { opacity: 0.7 },
  buttonText: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },
  linkRow: { alignItems: 'center', marginTop: 20 },
  link: { color: '#1B7F3A', fontSize: 14, fontWeight: '700' },
  mutedLink: { color: '#738078', fontSize: 14 },
});
