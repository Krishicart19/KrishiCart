import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Text } from './Typography';
import { deliveryPromise } from '../config/delivery';

const GREEN = '#1B7F3A';
const DARK_GREEN = '#173B2B';
const MUTED = '#738078';

// The current time, refreshed every minute so the countdown and the arrival day stay right while the screen is open
function useMinuteClock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60000);
    return () => clearInterval(timer);
  }, []);
  return now;
}

// "Delivery tomorrow" in the header, next to the PIN code
export function DeliveryPromiseInline() {
  const { arrival } = deliveryPromise(useMinuteClock());
  return (
    <View style={styles.inline}>
      <MaterialCommunityIcons name="truck-fast-outline" size={15} color={DARK_GREEN} />
      <Text numberOfLines={1} style={styles.inlineText}>Delivery {arrival === 'tomorrow' ? 'tomorrow' : `by ${arrival}`}</Text>
    </View>
  );
}

// "Get it tomorrow · Order within 2h 15m" on the product page and in the cart
export function DeliveryPromiseLine({ style }: { style?: object }) {
  const { arrival, timeLeft } = deliveryPromise(useMinuteClock());
  return (
    <View style={[styles.line, style]}>
      <MaterialCommunityIcons name="truck-fast-outline" size={18} color={GREEN} />
      <Text style={styles.lineText}>
        Get it <Text style={styles.lineStrong}>{arrival === 'tomorrow' ? 'tomorrow' : `by ${arrival}`}</Text>
        {timeLeft ? <Text style={styles.lineMuted}> · Order within <Text style={styles.lineCountdown}>{timeLeft}</Text></Text> : null}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  // Gives way to the language button beside it when the row is full
  inline: { alignItems: 'center', flexDirection: 'row', flexShrink: 1, gap: 4, marginRight: 8 },
  inlineText: { color: DARK_GREEN, flexShrink: 1, fontSize: 13, fontWeight: '700', lineHeight: 18 },
  line: { alignItems: 'center', flexDirection: 'row', gap: 8 },
  lineText: { color: DARK_GREEN, flex: 1, fontSize: 13, lineHeight: 18 },
  lineStrong: { color: GREEN, fontWeight: '700' },
  lineMuted: { color: MUTED },
  lineCountdown: { color: '#B3261E', fontWeight: '700' },
});
