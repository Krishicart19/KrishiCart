import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Linking, Platform, Pressable, Share, StyleSheet, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { Text } from './Typography';
import { api, ReferralSummary } from '../api';
import { useAuth } from '../context/AuthContext';
import { REFERRAL, referralShareMessage } from '../config/referrals';

const DARK = '#173B2B';
const GREEN = '#1B7F3A';
const YELLOW = '#FFE066';
const MUTED = '#738078';
const useNativeDriver = Platform.OS !== 'web';

// Profile's "Refer a friend" card: what each side gets, the customer's code with copy, WhatsApp and share buttons,
// their Krishi credit and how many friends have joined. The gift floats gently to draw the eye
export function ReferFriendCard() {
  const { token } = useAuth();
  const [summary, setSummary] = useState<ReferralSummary | null>(null);
  const [copied, setCopied] = useState(false);
  const float = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!token) return;
    api.getReferral(token).then(setSummary).catch((error) => console.error('Failed to load referral details:', error));
  }, [token]);

  useEffect(() => {
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(float, { toValue: 1, duration: 1400, easing: Easing.inOut(Easing.sin), useNativeDriver }),
      Animated.timing(float, { toValue: 0, duration: 1400, easing: Easing.inOut(Easing.sin), useNativeDriver }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [float]);

  if (!summary) return null;

  const message = referralShareMessage(summary.code);

  const copyCode = async () => {
    await Clipboard.setStringAsync(summary.code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  // wa.me works from the browser and opens the WhatsApp app on phones
  const inviteOnWhatsApp = () => {
    Linking.openURL(`https://wa.me/?text=${encodeURIComponent(message)}`).catch(() => {});
  };

  const shareElsewhere = async () => {
    try {
      await Share.share({ message });
    } catch {
      // Browsers without a share sheet: copy the whole message instead
      await Clipboard.setStringAsync(message);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }
  };

  return (
    <View style={styles.card}>
      <View style={styles.top}>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>Refer a friend</Text>
          <Text style={styles.subtitle}>
            Your friend gets <Text style={styles.strong}>₹{50 + summary.friendBonus} off</Text> their first order.
            You get <Text style={styles.strong}>₹{summary.referrerReward} Krishi credit</Text> once it's delivered.
          </Text>
        </View>
        <Animated.View style={[styles.gift, { transform: [{ translateY: float.interpolate({ inputRange: [0, 1], outputRange: [0, -5] }) }] }]}>
          <MaterialCommunityIcons name="gift-open-outline" size={30} color={DARK} />
        </Animated.View>
      </View>

      <Pressable onPress={copyCode} style={({ pressed }) => [styles.codeBox, pressed && { opacity: 0.8 }]} accessibilityLabel={`Copy referral code ${summary.code}`}>
        <View>
          <Text style={styles.codeLabel}>Your code</Text>
          <Text style={styles.code}>{summary.code}</Text>
        </View>
        <View style={styles.copy}>
          <Ionicons name={copied ? 'checkmark' : 'copy-outline'} size={16} color={GREEN} />
          <Text style={styles.copyText}>{copied ? 'Copied' : 'Copy'}</Text>
        </View>
      </Pressable>

      <View style={styles.actions}>
        <Pressable onPress={inviteOnWhatsApp} style={({ pressed }) => [styles.whatsapp, pressed && { opacity: 0.85 }]}>
          <Ionicons name="logo-whatsapp" size={18} color="#FFFFFF" />
          <Text style={styles.whatsappText}>Invite on WhatsApp</Text>
        </Pressable>
        <Pressable onPress={shareElsewhere} style={({ pressed }) => [styles.share, pressed && { opacity: 0.85 }]} accessibilityLabel="Share invite">
          <Ionicons name="share-social-outline" size={18} color={DARK} />
        </Pressable>
      </View>

      <View style={styles.stats}>
        <View style={styles.stat}>
          <Text style={styles.statValue}>₹{summary.creditBalance.toLocaleString('en-IN')}</Text>
          <Text style={styles.statLabel}>Krishi credit</Text>
        </View>
        <View style={styles.statDivider} />
        <View style={styles.stat}>
          <Text style={styles.statValue}>{summary.friendsJoined}</Text>
          <Text style={styles.statLabel}>Friends joined</Text>
        </View>
        <View style={styles.statDivider} />
        <View style={styles.stat}>
          <Text style={styles.statValue}>{summary.friendsRewarded}</Text>
          <Text style={styles.statLabel}>Rewards earned</Text>
        </View>
      </View>
      <Text style={styles.footnote}>Credit comes off your next orders automatically (up to {Math.round(REFERRAL.creditMaxShare * 100)}% of an order).</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: '#FFF8E1', borderColor: '#F3E3A6', borderRadius: 18, borderWidth: 1, marginTop: 20, padding: 16 },
  top: { alignItems: 'flex-start', flexDirection: 'row', gap: 12 },
  title: { color: DARK, fontSize: 18, fontWeight: '700' },
  subtitle: { color: '#4A5A52', fontSize: 13, lineHeight: 19, marginTop: 4 },
  strong: { color: GREEN, fontWeight: '700' },
  gift: { alignItems: 'center', backgroundColor: '#FFE58A', borderRadius: 26, height: 52, justifyContent: 'center', width: 52 },
  codeBox: { alignItems: 'center', backgroundColor: '#FFFFFF', borderColor: '#E8D48A', borderRadius: 12, borderStyle: 'dashed', borderWidth: 1.5, flexDirection: 'row', justifyContent: 'space-between', marginTop: 14, paddingHorizontal: 14, paddingVertical: 10 },
  codeLabel: { color: MUTED, fontSize: 12 },
  code: { color: DARK, fontSize: 20, fontWeight: '700', letterSpacing: 2 },
  copy: { alignItems: 'center', flexDirection: 'row', gap: 4 },
  copyText: { color: GREEN, fontSize: 13, fontWeight: '700' },
  actions: { flexDirection: 'row', gap: 10, marginTop: 12 },
  whatsapp: { alignItems: 'center', backgroundColor: '#1FA855', borderRadius: 12, flex: 1, flexDirection: 'row', gap: 8, justifyContent: 'center', paddingVertical: 12 },
  whatsappText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
  share: { alignItems: 'center', backgroundColor: YELLOW, borderRadius: 12, justifyContent: 'center', width: 48 },
  stats: { backgroundColor: '#FFFFFF', borderRadius: 12, flexDirection: 'row', marginTop: 14, paddingVertical: 10 },
  stat: { alignItems: 'center', flex: 1 },
  statValue: { color: DARK, fontSize: 16, fontWeight: '700' },
  statLabel: { color: MUTED, fontSize: 12, marginTop: 2 },
  statDivider: { backgroundColor: '#EEF0EF', width: 1 },
  footnote: { color: MUTED, fontSize: 12, lineHeight: 15, marginTop: 10 },
});
