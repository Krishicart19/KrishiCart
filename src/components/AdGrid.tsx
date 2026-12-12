import { StyleSheet, View } from 'react-native';
import { Text } from './Typography';

import { AdTileConfig } from '../config/promotions';

// Advertisement grid: small offer tiles, two per row
export function AdGrid({ tiles }: { tiles: AdTileConfig[] }) {
  if (tiles.length === 0) return null;

  return (
    <View style={styles.grid}>
      {tiles.map((tile) => (
        <View key={tile.title} style={[styles.tile, { backgroundColor: tile.backgroundColor }]}>
          <View style={styles.text}>
            <Text numberOfLines={2} style={[styles.title, { color: tile.textColor }]}>{tile.title}</Text>
            <Text numberOfLines={1} style={[styles.subtitle, { color: tile.textColor }]}>{tile.subtitle}</Text>
          </View>
          <Text style={styles.emoji}>{tile.emoji}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', marginBottom: 22, rowGap: 10 },
  tile: { alignItems: 'center', borderRadius: 14, flexDirection: 'row', height: 76, overflow: 'hidden', paddingHorizontal: 12, width: '48.5%' },
  text: { flex: 1 },
  title: { fontSize: 13, fontWeight: '800', lineHeight: 16 },
  subtitle: { fontSize: 11, fontWeight: '600', marginTop: 3, opacity: 0.8 },
  emoji: { fontSize: 30, marginLeft: 6 },
});
