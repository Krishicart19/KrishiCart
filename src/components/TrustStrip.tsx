import { StyleSheet, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Text } from './Typography';

type IconName = React.ComponentProps<typeof MaterialCommunityIcons>['name'];

// The day an order arrives is shown above this by DeliveryPromiseLine, so "Fast delivery" names no day of its own
const POINTS: { icon: IconName; label: string }[] = [
  { icon: 'shield-check-outline', label: 'Genuine brands' },
  { icon: 'cash-multiple', label: 'Cash on delivery' },
  { icon: 'truck-fast-outline', label: 'Fast delivery' },
];

// Three reasons to buy, side by side on the product page
export function TrustStrip() {
  return (
    <View style={styles.strip}>
      {POINTS.map((point) => (
        <View key={point.label} style={styles.point}>
          <View style={styles.iconCircle}>
            <MaterialCommunityIcons name={point.icon} size={22} color="#1B7F3A" />
          </View>
          <Text style={styles.label}>{point.label}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  strip: { flexDirection: 'row', gap: 8, marginTop: 16 },
  point: { alignItems: 'center', flex: 1, gap: 6 },
  iconCircle: { alignItems: 'center', backgroundColor: '#FFF4C2', borderRadius: 22, height: 44, justifyContent: 'center', width: 44 },
  label: { color: '#173B2B', fontSize: 12, fontWeight: '600', lineHeight: 16, textAlign: 'center' },
});
