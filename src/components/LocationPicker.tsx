import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Location from 'expo-location';
import { Text, TextInput } from './Typography';
import { api, FoundPlace, GeoPoint } from '../api';

const DARK = '#1F2430';
const MUTED = '#737985';
const GREEN = '#173B2B';
const BORDER = '#E4E7EA';
const RED = '#B3261E';

// A spot pinned on the map, with what to call it
export type PinnedPlace = GeoPoint & { label: string };

// The phone's position now; asks for permission the first time
export async function currentLocation(): Promise<GeoPoint> {
  const permission = await Location.requestForegroundPermissionsAsync();
  if (!permission.granted) throw new Error('Allow location for KrishiCart, or search for the place instead.');
  const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
  return { lat: position.coords.latitude, lng: position.coords.longitude };
}

// Pins a place for working out the distance: where the phone is now, or a place found by searching the map.
// onFound passes a found place's address on, so an empty address box can be filled in
export function LocationPicker({ title, value, token, onChange, onFound }: {
  title: string;
  value: PinnedPlace | null;
  token: string | null;
  onChange: (place: PinnedPlace | null) => void;
  onFound?: (place: FoundPlace) => void;
}) {
  const [busy, setBusy] = useState<'here' | 'search' | null>(null);
  const [error, setError] = useState('');
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<FoundPlace[] | null>(null);

  const useHere = async () => {
    setBusy('here');
    setError('');
    try {
      const point = await currentLocation();
      onChange({ ...point, label: 'My current location' });
      setSearching(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not find your location');
    } finally {
      setBusy(null);
    }
  };

  const search = async () => {
    if (!token || query.trim().length < 3) return;
    setBusy('search');
    setError('');
    try {
      const found = await api.searchPlaces(token, query.trim());
      setResults(found);
      if (found.length === 0) setError('Nothing found. Try the village or area name, then the town.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Search is not working right now');
    } finally {
      setBusy(null);
    }
  };

  const choose = (place: FoundPlace) => {
    onChange({ lat: place.lat, lng: place.lng, label: place.address || place.name });
    onFound?.(place);
    setSearching(false);
    setResults(null);
    setQuery('');
  };

  if (value) {
    return (
      <View style={styles.pinned}>
        <Ionicons name="location" size={20} color={GREEN} />
        <View style={{ flex: 1 }}>
          <Text style={styles.pinnedTitle}>{title}: pinned</Text>
          <Text style={styles.pinnedLabel} numberOfLines={2}>{value.label}</Text>
        </View>
        <Pressable onPress={() => onChange(null)} style={styles.changeButton} accessibilityRole="button" accessibilityLabel={`Change ${title}`}>
          <Text style={styles.changeText}>Change</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={styles.box}>
      <Text style={styles.title}>{title} on the map</Text>
      <View style={styles.buttons}>
        <Pressable onPress={useHere} disabled={busy !== null} style={styles.button} accessibilityRole="button">
          {busy === 'here' ? <ActivityIndicator size="small" color={GREEN} /> : <Ionicons name="locate" size={18} color={GREEN} />}
          <Text style={styles.buttonText}>I am here now</Text>
        </Pressable>
        <Pressable onPress={() => setSearching((open) => !open)} disabled={busy !== null} style={[styles.button, searching && styles.buttonOn]} accessibilityRole="button">
          <Ionicons name="search" size={18} color={GREEN} />
          <Text style={styles.buttonText}>Search a place</Text>
        </Pressable>
      </View>
      {searching && (
        <View style={styles.searchRow}>
          <TextInput
            value={query}
            onChangeText={setQuery}
            onSubmitEditing={search}
            placeholder="Village, area or landmark, town"
            placeholderTextColor="#A0A6AE"
            style={styles.searchInput}
            returnKeyType="search"
            autoFocus
          />
          <Pressable onPress={search} disabled={busy !== null || query.trim().length < 3} style={[styles.searchButton, query.trim().length < 3 && { opacity: 0.5 }]} accessibilityRole="button" accessibilityLabel="Search">
            {busy === 'search' ? <ActivityIndicator size="small" color={DARK} /> : <Ionicons name="arrow-forward" size={20} color={DARK} />}
          </Pressable>
        </View>
      )}
      {searching && results && results.map((place, index) => (
        <Pressable key={`${place.lat},${place.lng},${index}`} onPress={() => choose(place)} style={styles.result} accessibilityRole="button">
          <Ionicons name="location-outline" size={18} color={MUTED} />
          <View style={{ flex: 1 }}>
            <Text style={styles.resultName}>{place.name}</Text>
            <Text style={styles.resultAddress} numberOfLines={2}>{place.address}</Text>
          </View>
        </Pressable>
      ))}
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { backgroundColor: '#F7F9F8', borderColor: BORDER, borderRadius: 12, borderWidth: 1, marginTop: 10, padding: 10 },
  title: { color: MUTED, fontSize: 12, fontWeight: '600', marginBottom: 8 },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  button: { alignItems: 'center', backgroundColor: '#FFFFFF', borderColor: BORDER, borderRadius: 10, borderWidth: 1, flexDirection: 'row', gap: 6, paddingHorizontal: 12, paddingVertical: 9 },
  buttonOn: { borderColor: GREEN },
  buttonText: { color: GREEN, fontSize: 13, fontWeight: '700' },
  searchRow: { flexDirection: 'row', gap: 8, marginTop: 10 },
  searchInput: { backgroundColor: '#FFFFFF', borderColor: BORDER, borderRadius: 10, borderWidth: 1, color: DARK, flex: 1, fontSize: 14, paddingHorizontal: 12, paddingVertical: 9 },
  searchButton: { alignItems: 'center', backgroundColor: '#FFD60A', borderRadius: 10, justifyContent: 'center', width: 44 },
  result: { alignItems: 'flex-start', backgroundColor: '#FFFFFF', borderColor: BORDER, borderRadius: 10, borderWidth: 1, flexDirection: 'row', gap: 8, marginTop: 6, padding: 10 },
  resultName: { color: DARK, fontSize: 14, fontWeight: '700' },
  resultAddress: { color: MUTED, fontSize: 12, marginTop: 1 },
  error: { color: RED, fontSize: 12, marginTop: 8 },
  pinned: { alignItems: 'center', backgroundColor: '#EEF6F1', borderColor: '#CFE3D7', borderRadius: 12, borderWidth: 1, flexDirection: 'row', gap: 10, marginTop: 10, padding: 10 },
  pinnedTitle: { color: GREEN, fontSize: 13, fontWeight: '700' },
  pinnedLabel: { color: MUTED, fontSize: 12, marginTop: 1 },
  changeButton: { paddingHorizontal: 8, paddingVertical: 6 },
  changeText: { color: GREEN, fontSize: 13, fontWeight: '700', textDecorationLine: 'underline' },
});
