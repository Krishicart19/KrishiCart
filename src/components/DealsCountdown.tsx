import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from './Typography';

// Weekly deals end at the last second of Sunday, local time
function endOfWeek(now: Date): Date {
  const end = new Date(now);
  const daysUntilSunday = (7 - now.getDay()) % 7;
  end.setDate(now.getDate() + daysUntilSunday);
  end.setHours(23, 59, 59, 999);
  return end;
}

const pad = (value: number) => String(value).padStart(2, '0');

// Live "Ends in 2d 04:12:09" timer for the deals of the week
export function DealsCountdown() {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const remaining = Math.max(0, endOfWeek(now).getTime() - now.getTime());
  const totalSeconds = Math.floor(remaining / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  return (
    <View style={styles.box}>
      <Text style={styles.label}>Ends in</Text>
      <Text style={styles.time}>
        {days > 0 ? `${days}d ` : ''}{pad(hours)}:{pad(minutes)}:{pad(seconds)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { alignItems: 'center', backgroundColor: '#FFC107', borderRadius: 10, flexDirection: 'row', gap: 6, paddingHorizontal: 10, paddingVertical: 6 },
  label: { color: 'rgba(23, 59, 43, 0.75)', fontSize: 12, fontWeight: '400' },
  time: { color: '#173B2B', fontSize: 13, fontVariant: ['tabular-nums'], fontWeight: '700' },
});
