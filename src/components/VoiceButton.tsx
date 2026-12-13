import { useEffect, useRef } from 'react';
import { Animated, Easing, Platform, Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { JagannathEmblem } from './JagannathEmblem';

// The Jagannath symbol in the header, which opens the voice assistant. A soft ring spreads from it every few seconds
// and a small microphone marks it as something to talk to
export function VoiceButton({ onPress }: { onPress: () => void }) {
  const ring = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const useNativeDriver = Platform.OS !== 'web';
    const loop = Animated.loop(Animated.sequence([
      Animated.delay(1800),
      Animated.timing(ring, { toValue: 1, duration: 1100, easing: Easing.out(Easing.quad), useNativeDriver }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [ring]);

  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel="Shop by voice" hitSlop={4} style={({ pressed }) => [styles.button, pressed && styles.pressed]}>
      <Animated.View
        pointerEvents="none"
        style={[styles.ring, {
          opacity: ring.interpolate({ inputRange: [0, 0.1, 1], outputRange: [0, 0.6, 0] }),
          transform: [
            { scaleX: ring.interpolate({ inputRange: [0, 1], outputRange: [1, 1.22] }) },
            { scaleY: ring.interpolate({ inputRange: [0, 1], outputRange: [1, 1.3] }) },
          ],
        }]}
      />
      <JagannathEmblem size={14.5} />
      <View style={styles.microphone}>
        <Ionicons name="mic" size={10} color="#FFFFFF" />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { alignItems: 'center', backgroundColor: '#FFFFFF', borderRadius: 14, height: 42, justifyContent: 'center', width: 56 },
  pressed: { opacity: 0.6 },
  ring: { borderColor: '#1B7F3A', borderRadius: 14, borderWidth: 2, bottom: 0, left: 0, position: 'absolute', right: 0, top: 0 },
  microphone: { alignItems: 'center', backgroundColor: '#1B7F3A', borderColor: '#FFFFFF', borderRadius: 9, borderWidth: 1.5, bottom: -5, height: 18, justifyContent: 'center', position: 'absolute', right: -4, width: 18 },
});
