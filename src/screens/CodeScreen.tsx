import { useEffect, useState } from 'react';
import { ActivityIndicator, BackHandler, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text, TextInput } from '../components/Typography';

// A new SMS can be asked for after this long, so an impatient customer doesn't use up the few they can get
const RESEND_SECONDS = 30;

type Props = {
  mobileNumber: string;
  buttonLabel: string;
  // Both throw an Error with a message for the customer when it doesn't work
  onSubmit: (code: string) => Promise<void>;
  onResend: () => Promise<void>;
  onBack: () => void;
};

// The last step of signing in or creating an account: the 6-digit code sent to the mobile number by SMS
export function CodeScreen({ mobileNumber, buttonLabel, onSubmit, onResend, onBack }: Props) {
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(false);
  const [wait, setWait] = useState(RESEND_SECONDS);

  useEffect(() => {
    if (wait === 0) return;
    const timer = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  useEffect(() => {
    if (Platform.OS === 'web') return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      onBack();
      return true;
    });
    return () => subscription.remove();
  }, [onBack]);

  const run = async (action: () => Promise<void>) => {
    setError('');
    setNotice('');
    setLoading(true);
    try {
      await action();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const submit = (entered: string) => {
    if (loading) return;
    if (!/^\d{6}$/.test(entered)) {
      setError('Enter the 6-digit code from the SMS');
      return;
    }
    run(() => onSubmit(entered));
  };

  const change = (text: string) => {
    const digits = text.replace(/\D/g, '').slice(0, 6);
    setCode(digits);
    // Goes on by itself at the sixth digit, also when the phone fills in the code from the SMS
    if (digits.length === 6 && digits !== code) submit(digits);
  };

  const resend = () => run(async () => {
    await onResend();
    setCode('');
    setWait(RESEND_SECONDS);
    setNotice('A new code has been sent.');
  });

  return (
    <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
        <View style={styles.header}>
          <Text style={styles.title}>Enter the OTP</Text>
          <Text style={styles.subtitle}>{`We sent a 6-digit code by SMS to +91 ${mobileNumber}.`}</Text>
        </View>

        <View style={styles.form}>
          {error ? <Text style={styles.error}>{error}</Text> : null}
          {notice ? <Text style={styles.notice}>{notice}</Text> : null}

          <TextInput
            style={styles.input}
            value={code}
            onChangeText={change}
            onSubmitEditing={() => submit(code)}
            placeholder="••••••"
            placeholderTextColor="#BBB"
            keyboardType="number-pad"
            maxLength={6}
            textContentType="oneTimeCode"
            autoComplete="sms-otp"
            accessibilityLabel="6-digit code"
            autoFocus
          />

          <Pressable style={[styles.button, loading && styles.buttonDisabled]} onPress={() => submit(code)} disabled={loading}>
            {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.buttonText}>{buttonLabel}</Text>}
          </Pressable>

          <Pressable onPress={resend} disabled={loading || wait > 0} style={styles.linkRow}>
            <Text style={wait > 0 ? styles.mutedLink : styles.link}>{wait > 0 ? `Send a new code in ${wait} seconds` : "Didn't get it? Send a new code"}</Text>
          </Pressable>
          <Pressable onPress={onBack} style={styles.linkRow}>
            <Text style={styles.mutedLink}>Change mobile number</Text>
          </Pressable>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

// Matches the password reset screen
const styles = StyleSheet.create({
  container: { backgroundColor: '#FFFFFF', flex: 1 },
  scrollContent: { flexGrow: 1, justifyContent: 'center', padding: 24 },
  header: { alignItems: 'center', marginBottom: 32 },
  title: { color: '#173B2B', fontSize: 26, fontWeight: '700', marginBottom: 8 },
  subtitle: { color: '#738078', fontSize: 15, lineHeight: 22, textAlign: 'center' },
  form: { alignSelf: 'center', maxWidth: 400, width: '100%' },
  error: { backgroundColor: '#FFE5E5', borderRadius: 8, color: '#D94C34', marginBottom: 16, padding: 12, textAlign: 'center' },
  notice: { backgroundColor: '#E9F5EC', borderRadius: 8, color: '#1B7F3A', marginBottom: 16, padding: 12, textAlign: 'center' },
  // Spaced-out digits read like a code
  input: { backgroundColor: '#FFFFFF', borderColor: '#E7E9EE', borderRadius: 12, borderWidth: 1, color: '#173B2B', fontSize: 24, letterSpacing: 8, marginBottom: 16, padding: 14, textAlign: 'center' },
  button: { alignItems: 'center', backgroundColor: '#173B2B', borderRadius: 12, padding: 16 },
  buttonDisabled: { opacity: 0.7 },
  buttonText: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },
  linkRow: { alignItems: 'center', marginTop: 20 },
  link: { color: '#1B7F3A', fontSize: 14, fontWeight: '700' },
  mutedLink: { color: '#738078', fontSize: 14 },
});
