import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { Text } from './Typography';
import { VehicleType } from '../api';
import { Load, STANDARD_VEHICLE_ID, vehicleDeliveryFee, vehicleFits } from '../config/delivery';
import { vehicleIcon } from './vehicleIcon';

const DARK = '#173B2B';
const MUTED = '#5F6F66';

// "about 500 kg", or what makes the order need a vehicle
function loadText(load: Load): string | null {
  if (load.weightKg > 0 && load.bulky) return `About ${load.weightKg} kg, with large items`;
  if (load.weightKg > 0) return `About ${load.weightKg} kg`;
  if (load.bulky) return 'Has large items (sheets or tanks)';
  return null;
}

// At checkout: how the order comes. Vehicles too small for the order are greyed out; each shows what it costs.
// The two-wheeler keeps the usual free / ₹40 rule; bigger vehicles cost their base fare
export function DeliveryVehiclePicker({ vehicles, load, itemsTotal, selectedId, onSelect }: {
  vehicles: VehicleType[]; load: Load; itemsTotal: number; selectedId: string | null; onSelect: (id: string) => void;
}) {
  const selected = vehicles.find((vehicle) => vehicle.id === selectedId);
  const weight = loadText(load);
  return (
    <View style={styles.section}>
      <Text style={styles.title}>Delivery vehicle</Text>
      {weight && <Text style={styles.subtitle}>{weight}. We picked the smallest vehicle that fits.</Text>}
      {vehicles.map((vehicle) => {
        const fits = vehicleFits(vehicle, load);
        const isSelected = vehicle.id === selectedId;
        const fee = vehicleDeliveryFee(vehicle, itemsTotal);
        return (
          <Pressable
            key={vehicle.id}
            onPress={() => onSelect(vehicle.id)}
            disabled={!fits}
            style={[styles.card, isSelected && styles.cardOn, !fits && styles.cardOff]}
            accessibilityRole="radio"
            accessibilityState={{ selected: isSelected, disabled: !fits }}
            accessibilityLabel={`${vehicle.name}, ${fee === 0 ? 'free delivery' : `₹${fee}`}`}
          >
            <View style={styles.icon}><MaterialCommunityIcons name={vehicleIcon(vehicle.id)} size={26} color={DARK} /></View>
            <View style={{ flex: 1 }}>
              <Text style={styles.name}>{vehicle.name}</Text>
              <Text style={styles.small}>{fits ? vehicle.capacity ?? '' : 'Too small for this order'}</Text>
            </View>
            <Text style={[styles.fee, fee === 0 && styles.free]}>{fee === 0 ? 'FREE' : `₹${fee}`}</Text>
            <Ionicons name={isSelected ? 'radio-button-on' : 'radio-button-off'} size={22} color={isSelected ? DARK : '#B8BEC5'} />
          </Pressable>
        );
      })}
      {selected && selected.id !== STANDARD_VEHICLE_ID && (
        <Text style={styles.note}>
          The {selected.name} charge covers the first {Number.isInteger(selected.baseKm) ? selected.baseKm : selected.baseKm.toFixed(1)} km from the shop. If you are farther, the shop will call you about the extra.
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { marginBottom: 24 },
  title: { color: DARK, fontSize: 16, fontWeight: '700', marginBottom: 4 },
  subtitle: { color: MUTED, fontSize: 13, marginBottom: 8 },
  card: { alignItems: 'center', backgroundColor: '#FFFFFF', borderColor: '#E4E7EA', borderRadius: 12, borderWidth: 1.5, flexDirection: 'row', gap: 10, marginTop: 8, padding: 12 },
  cardOn: { backgroundColor: '#FFFBEA', borderColor: DARK },
  cardOff: { opacity: 0.45 },
  icon: { alignItems: 'center', backgroundColor: '#F0F6FC', borderRadius: 10, height: 42, justifyContent: 'center', width: 42 },
  name: { color: DARK, fontSize: 15, fontWeight: '700' },
  small: { color: MUTED, fontSize: 12, marginTop: 1 },
  fee: { color: DARK, fontSize: 15, fontWeight: '700', marginRight: 4 },
  free: { color: '#2E7D32' },
  note: { color: MUTED, fontSize: 12, lineHeight: 17, marginTop: 8 },
});
