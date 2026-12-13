import { useEffect, useRef } from 'react';
import { Animated, Easing, Platform, StyleSheet, View } from 'react-native';

// Header yellow (#FFD60A) above the curve, transparent below it. 640 wide with a wave every 80, so sliding it by exactly
// one wave and starting over looks endless, and it always reaches past the app's 480 maximum width.
const WAVE = require('../../assets/header-wave.png');
const PICTURE_WIDTH = 640;
const WAVE_LENGTH = 80;
const FLOW_MS = 4000;

export const HEADER_WAVE_HEIGHT = 12;

// Gently flowing wavy edge that hangs from the bottom of a yellow header part, over the content below.
// Takes no space in the layout, so whatever comes under it has to leave HEADER_WAVE_HEIGHT free.
export function HeaderWave() {
  const progress = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.timing(progress, { toValue: 1, duration: FLOW_MS, easing: Easing.linear, useNativeDriver: Platform.OS !== 'web' }),
    );
    loop.start();
    return () => loop.stop();
  }, [progress]);

  return (
    <View pointerEvents="none" style={styles.edge}>
      <Animated.Image
        source={WAVE}
        resizeMode="stretch"
        style={[styles.wave, { transform: [{ translateX: progress.interpolate({ inputRange: [0, 1], outputRange: [0, -WAVE_LENGTH] }) }] }]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  // Overlaps the header by 1, so no hairline shows between them
  edge: { height: HEADER_WAVE_HEIGHT, left: 0, marginTop: -1, overflow: 'hidden', position: 'absolute', right: 0, top: '100%' },
  wave: { height: HEADER_WAVE_HEIGHT, left: 0, position: 'absolute', top: 0, width: PICTURE_WIDTH },
});
