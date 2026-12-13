import { useEffect } from 'react';
import { Animated, Easing, Platform, StyleSheet, View } from 'react-native';
import { HeaderWave } from './HeaderWave';
import type { DimensionValue, StyleProp, ViewStyle } from 'react-native';

// One pulse shared by every placeholder on screen, so they all breathe together and it costs the same for any number
const pulse = new Animated.Value(0);
const pulseOpacity = pulse.interpolate({ inputRange: [0, 1], outputRange: [0.45, 1] });
let running = false;
function startPulse() {
  if (running) return;
  running = true;
  const useNativeDriver = Platform.OS !== 'web';
  Animated.loop(
    Animated.sequence([
      Animated.timing(pulse, { toValue: 1, duration: 700, easing: Easing.inOut(Easing.ease), useNativeDriver }),
      Animated.timing(pulse, { toValue: 0, duration: 700, easing: Easing.inOut(Easing.ease), useNativeDriver }),
    ]),
  ).start();
}

// A grey block standing in for content that is still loading
export function Skeleton({ width = '100%', height, radius = 8, style }: { width?: DimensionValue; height: DimensionValue; radius?: number; style?: StyleProp<ViewStyle> }) {
  useEffect(startPulse, []);
  return <Animated.View style={[styles.block, { width, height, borderRadius: radius, opacity: pulseOpacity }, style]} />;
}

// The shape of the Home page (logo row, search bar, banner, category tiles and a product row) while it loads
export function HomeSkeleton() {
  return (
    <View style={styles.home}>
      <View style={styles.header}>
        <HeaderWave />
        <View style={styles.row}>
          <Skeleton width={130} height={28} style={styles.headerBlock} />
          <Skeleton width={46} height={46} radius={14} style={styles.headerBlock} />
        </View>
        <Skeleton height={46} radius={12} style={[styles.headerBlock, styles.gap]} />
      </View>
      <Skeleton height={150} radius={18} style={styles.gap} />
      <View style={[styles.tiles, styles.gap]}>
        {Array.from({ length: 8 }, (_, index) => (
          <View key={index} style={styles.tile}>
            <Skeleton height={64} radius={14} />
            <Skeleton width="70%" height={10} style={styles.tileLabel} />
          </View>
        ))}
      </View>
      <Skeleton width={170} height={20} style={styles.gap} />
      <View style={[styles.row, styles.cards]}>
        {Array.from({ length: 2 }, (_, index) => (
          <View key={index} style={styles.card}>
            <Skeleton height={140} radius={10} />
            <Skeleton width="85%" height={12} style={styles.cardLine} />
            <Skeleton width="50%" height={12} style={styles.cardLine} />
            <Skeleton height={32} radius={8} style={styles.cardLine} />
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  block: { backgroundColor: '#E8EDF2' },
  home: { backgroundColor: '#FFFFFF', flex: 1, paddingHorizontal: 18 },
  // Same yellow as the real header, running to the screen edges
  header: { backgroundColor: '#FFD60A', marginHorizontal: -18, paddingBottom: 10, paddingHorizontal: 18, paddingTop: 24 },
  headerBlock: { backgroundColor: '#FFF3B0' },
  row: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between' },
  gap: { marginTop: 16 },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 12 },
  tile: { width: '23%' },
  tileLabel: { alignSelf: 'center', marginTop: 6 },
  cards: { alignItems: 'flex-start', gap: 12, justifyContent: 'flex-start', marginTop: 12 },
  card: { width: 150 },
  cardLine: { marginTop: 8 },
});
