import { useEffect, useRef } from 'react';
import { Animated, Easing, Platform, StyleSheet, View } from 'react-native';

// Lights inside the ball: colour, where each sits and how big it is as shares of the ball, and how many turns it makes
// per round (whole numbers, so the round can start over without a jump)
const LIGHTS = [
  { color: '41, 121, 255', x: 0.1, y: 0.3, size: 0.95, turns: 1 },
  { color: '255, 45, 135', x: 0.42, y: -0.08, size: 0.8, turns: -1 },
  { color: '0, 229, 255', x: -0.12, y: -0.05, size: 0.75, turns: 2 },
  { color: '165, 70, 255', x: 0.38, y: 0.42, size: 0.78, turns: 1 },
  { color: '60, 235, 170', x: 0.02, y: 0.5, size: 0.55, turns: -2 },
];
const ROUND_MS = 7000;

// The Assistant's symbol: a glass ball with coloured lights swirling around a bright heart
export function AssistantSymbol({ size }: { size: number }) {
  const round = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop = Animated.loop(Animated.timing(round, { toValue: 1, duration: ROUND_MS, easing: Easing.linear, useNativeDriver: Platform.OS !== 'web' }));
    loop.start();
    return () => loop.stop();
  }, [round]);

  return (
    <View style={[styles.ball, { borderRadius: size / 2, height: size, width: size }]}>
      {LIGHTS.map(({ color, x, y, size: share, turns }) => (
        <Animated.View
          key={color}
          style={[StyleSheet.absoluteFill, { transform: [{ rotate: round.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${turns * 360}deg`] }) }] }]}
        >
          <View
            style={{
              backgroundImage: `radial-gradient(circle at center, rgba(${color}, 0.95) 0%, rgba(${color}, 0.6) 40%, rgba(${color}, 0) 70%)`,
              height: size * share,
              left: size * x,
              position: 'absolute',
              top: size * y,
              width: size * share,
            }}
          />
        </Animated.View>
      ))}
      <View style={[StyleSheet.absoluteFill, styles.heart]} />
      {/* Light from above on the glass, and its edge */}
      <View style={[StyleSheet.absoluteFill, styles.glass, { borderRadius: size / 2 }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  ball: { backgroundColor: '#4A2BD0', backgroundImage: 'linear-gradient(135deg, #2F6BFF 0%, #5A2BE0 50%, #D02BB8 100%)', overflow: 'hidden' },
  heart: { backgroundImage: 'radial-gradient(circle at center, rgba(255, 255, 255, 0.95) 0%, rgba(255, 255, 255, 0.5) 18%, rgba(255, 255, 255, 0) 42%)' },
  glass: { backgroundImage: 'linear-gradient(to bottom, rgba(255, 255, 255, 0.35) 0%, rgba(255, 255, 255, 0) 38%)', borderColor: 'rgba(255, 255, 255, 0.45)', borderWidth: 1 },
});
