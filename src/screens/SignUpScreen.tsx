import React, { useCallback, useState } from 'react';
import { View, Pressable, StyleSheet, ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView } from 'react-native';
import { Text, TextInput } from '../components/Typography';
import { useAuth } from '../context/AuthContext';
import { CodeScreen } from './CodeScreen';

type Props = {
  onSwitchToSignIn: () => void;
};

export function SignUpScreen({ onSwitchToSignIn }: Props) {
  const { signUp } = useAuth();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [mobileNumber, setMobileNumber] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pinCode, setPinCode] = useState('');
  const [address, setAddress] = useState('');
  const [referralCode, setReferralCode] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [codeSent, setCodeSent] = useState(false);
  const backToDetails = useCallback(() => setCodeSent(false), []);
  const details = {
    fullName: fullName.trim(),
    email: email.trim(),
    mobileNumber: mobileNumber.trim(),
    password,
    pinCode: pinCode.trim(),
    address: address.trim(),
    referralCode: referralCode.trim() || undefined,
  };

  const handleSignUp = async () => {
    if (!fullName.trim() || !email.trim() || !mobileNumber.trim() ||
        !password || !confirmPassword || !pinCode.trim() || !address.trim()) {
      setError('Please fill in all fields');
      return;
    }

    if (password !== confirmPassword) {
      setError('Passwords do not match');
      return;
    }

    if (password.length < 8) {
      setError('Password must be at least 8 characters');
      return;
    }

    if (!/^\d{6}$/.test(pinCode.trim())) {
      setError('PIN code must be 6 digits');
      return;
    }

    if (!/^\d{10}$/.test(mobileNumber.trim())) {
      setError('Mobile number must be 10 digits');
      return;
    }

    setError('');
    setLoading(true);

    try {
      if (!(await signUp(details))) setCodeSent(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign up failed');
    } finally {
      setLoading(false);
    }
  };

  if (codeSent) {
    return (
      <CodeScreen
        mobileNumber={details.mobileNumber}
        buttonLabel="Create Account"
        onSubmit={async (code) => { await signUp(details, code); }}
        onResend={async () => { await signUp(details); }}
        onBack={backToDetails}
      />
    );
  }

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.header}>
          <View style={styles.brandBox}>
            <Text style={styles.brandText}>Krishi</Text>
            <Text style={[styles.brandText, styles.brandAccent]}>Cart</Text>
          </View>
          <Text style={styles.subtitle}>Create your account</Text>
        </View>

        <View style={styles.form}>
          {error ? <Text style={styles.error}>{error}</Text> : null}

          <View style={styles.inputGroup}>
            <Text style={styles.label}>Full Name</Text>
            <TextInput
              style={styles.input}
              value={fullName}
              onChangeText={setFullName}
              placeholder="Enter your full name"
              placeholderTextColor="#999"
              autoCapitalize="words"
            />
          </View>

          <View style={styles.inputGroup}>
            <Text style={styles.label}>Email</Text>
            <TextInput
              style={styles.input}
              value={email}
              onChangeText={setEmail}
              placeholder="Enter your email"
              placeholderTextColor="#999"
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
            />
          </View>

          <View style={styles.inputGroup}>
            <Text style={styles.label}>Mobile Number</Text>
            <TextInput
              style={styles.input}
              value={mobileNumber}
              onChangeText={setMobileNumber}
              placeholder="Enter 10-digit mobile number"
              placeholderTextColor="#999"
              keyboardType="phone-pad"
              maxLength={10}
            />
          </View>

          <View style={styles.row}>
            <View style={[styles.inputGroup, styles.halfWidth]}>
              <Text style={styles.label}>Password</Text>
              <TextInput
                style={styles.input}
                value={password}
                onChangeText={setPassword}
                placeholder="Min 8 characters"
                placeholderTextColor="#999"
                secureTextEntry
              />
            </View>

            <View style={[styles.inputGroup, styles.halfWidth]}>
              <Text style={styles.label}>Confirm Password</Text>
              <TextInput
                style={styles.input}
                value={confirmPassword}
                onChangeText={setConfirmPassword}
                placeholder="Confirm password"
                placeholderTextColor="#999"
                secureTextEntry
              />
            </View>
          </View>

          <View style={styles.inputGroup}>
            <Text style={styles.label}>PIN Code</Text>
            <TextInput
              style={styles.input}
              value={pinCode}
              onChangeText={setPinCode}
              placeholder="Enter 6-digit PIN code"
              placeholderTextColor="#999"
              keyboardType="number-pad"
              maxLength={6}
            />
          </View>

          <View style={styles.inputGroup}>
            <Text style={styles.label}>Address</Text>
            <TextInput
              style={[styles.input, styles.textArea]}
              value={address}
              onChangeText={setAddress}
              placeholder="Enter your full address"
              placeholderTextColor="#999"
              multiline
              numberOfLines={3}
              textAlignVertical="top"
            />
          </View>

          <View style={styles.inputGroup}>
            <Text style={styles.label}>Referral code (optional)</Text>
            <TextInput
              style={styles.input}
              value={referralCode}
              onChangeText={(text) => setReferralCode(text.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
              placeholder="Got a code from a friend? e.g. KC7XQ2MP"
              placeholderTextColor="#999"
              autoCapitalize="characters"
              autoCorrect={false}
              maxLength={12}
            />
            <Text style={styles.referralHint}>A friend's code gets you ₹20 extra off your first order</Text>
          </View>

          <Pressable
            style={[styles.button, loading && styles.buttonDisabled]}
            onPress={handleSignUp}
            disabled={loading}
          >
            {loading ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.buttonText}>Create Account</Text>
            )}
          </Pressable>

          <View style={styles.switchRow}>
            <Text style={styles.switchText}>Already have an account? </Text>
            <Pressable onPress={onSwitchToSignIn}>
              <Text style={styles.switchLink}>Sign In</Text>
            </Pressable>
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  scrollContent: {
    flexGrow: 1,
    padding: 24,
    paddingTop: 40,
  },
  header: {
    alignItems: 'center',
    marginBottom: 30,
  },
  brandBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFD60A',
    borderRadius: 16,
    paddingHorizontal: 20,
    paddingVertical: 12,
    marginBottom: 16,
  },
  brandText: {
    color: '#1B7F3A',
    fontSize: 28,
    fontWeight: '800',
  },
  brandAccent: {
    color: '#1B7F3A',
    marginLeft: 4,
  },
  subtitle: {
    color: '#738078',
    fontSize: 16,
  },
  form: {
    width: '100%',
    maxWidth: 500,
    alignSelf: 'center',
  },
  error: {
    backgroundColor: '#FFE5E5',
    color: '#D94C34',
    padding: 12,
    borderRadius: 8,
    marginBottom: 16,
    textAlign: 'center',
  },
  inputGroup: {
    marginBottom: 16,
  },
  row: {
    flexDirection: 'row',
    gap: 12,
  },
  halfWidth: {
    flex: 1,
  },
  referralHint: {
    color: '#1B7F3A',
    fontSize: 12,
    marginTop: 6,
  },
  label: {
    color: '#173B2B',
    fontSize: 14,
    fontWeight: '700',
    marginBottom: 8,
  },
  input: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E7E9EE',
    padding: 14,
    fontSize: 16,
    color: '#173B2B',
  },
  textArea: {
    minHeight: 80,
    paddingTop: 14,
  },
  button: {
    backgroundColor: '#173B2B',
    borderRadius: 12,
    padding: 16,
    alignItems: 'center',
    marginTop: 8,
  },
  buttonDisabled: {
    opacity: 0.7,
  },
  buttonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
  switchRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginTop: 24,
    marginBottom: 40,
  },
  switchText: {
    color: '#738078',
    fontSize: 14,
  },
  switchLink: {
    color: '#173B2B',
    fontSize: 14,
    fontWeight: '700',
  },
});
