import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, PanResponder, Platform, Pressable, StyleSheet, View, ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AssistantSymbol } from './AssistantSymbol';

const SIZE = 38;
// The round symbol inside its square tile
const BALL = 28;
// Kept between the symbol and the edges of the screen
const EDGE = 6;
// A finger never holds quite still, so a shorter move than this is a tap
const DRAG_START = 6;

// Where the customer last left the symbol, also after the app is closed
const POSITION_KEY = '@KrishiCart:assistantPosition';
type Position = { x: number; y: number };
let lastPosition: Position | null = null;
const positionRead = AsyncStorage.getItem(POSITION_KEY)
  .then((stored) => {
    const position = stored ? JSON.parse(stored) : null;
    if (!lastPosition && Number.isFinite(position?.x) && Number.isFinite(position?.y)) lastPosition = position;
  })
  .catch(() => { /* it starts in the top corner */ });

// The way into the Assistant: its symbol, blinking once a second over every page. It can be dragged anywhere on the screen and
// stays there; a tap opens the Assistant
export function AssistantBubble({ onPress }: { onPress: () => void }) {
  const insets = useSafeAreaInsets();
  const [area, setArea] = useState<{ width: number; height: number } | null>(null);
  // Shown only once its place is known, so it doesn't jump
  const [placed, setPlaced] = useState(false);
  const light = useRef(new Animated.Value(1)).current;
  const place = useRef(new Animated.ValueXY()).current;
  const current = useRef<Position>({ x: 0, y: 0 });
  const dragged = useRef(false);

  // Inside the screen, also after it was turned or on a smaller window
  const within = ({ x, y }: Position): Position => ({
    x: Math.max(EDGE, Math.min(x, (area?.width ?? 0) - SIZE - EDGE)),
    y: Math.max(insets.top + EDGE, Math.min(y, (area?.height ?? 0) - insets.bottom - SIZE - EDGE)),
  });
  const latest = useRef(within);
  latest.current = within;

  useEffect(() => {
    if (!area) return;
    let stale = false;
    positionRead.then(() => {
      if (stale) return;
      // At first in the top corner, just left of where pages have their own button
      current.current = latest.current(lastPosition ?? { x: area.width - SIZE - 58, y: insets.top + 21 });
      place.setValue(current.current);
      setPlaced(true);
    });
    return () => { stale = true; };
  }, [area, insets.top, insets.bottom, place]);

  useEffect(() => {
    const fade = (toValue: number) => Animated.timing(light, { toValue, duration: 500, easing: Easing.inOut(Easing.quad), useNativeDriver: Platform.OS !== 'web' });
    const loop = Animated.loop(Animated.sequence([fade(0), fade(1)]));
    loop.start();
    return () => loop.stop();
  }, [light]);

  const drag = useRef((() => {
    const follow = (dx: number, dy: number) => {
      const position = latest.current({ x: current.current.x + dx, y: current.current.y + dy });
      place.setValue(position);
      return position;
    };
    const drop = (dx: number, dy: number) => {
      current.current = follow(dx, dy);
      lastPosition = current.current;
      AsyncStorage.setItem(POSITION_KEY, JSON.stringify(lastPosition)).catch(() => {});
    };
    return PanResponder.create({
      // Takes over from the tap once the finger really moves
      onMoveShouldSetPanResponderCapture: (_, { dx, dy }) => Math.hypot(dx, dy) > DRAG_START,
      onPanResponderGrant: () => { dragged.current = true; },
      onPanResponderMove: (_, { dx, dy }) => { follow(dx, dy); },
      onPanResponderRelease: (_, { dx, dy }) => drop(dx, dy),
      onPanResponderTerminate: (_, { dx, dy }) => drop(dx, dy),
      onPanResponderTerminationRequest: () => false,
    });
  })()).current;

  return (
    <View pointerEvents="box-none" onLayout={({ nativeEvent: { layout } }) => setArea({ width: layout.width, height: layout.height })} style={styles.layer}>
      {placed && (
        <Animated.View {...drag.panHandlers} style={[styles.place, { transform: place.getTranslateTransform() }]}>
          <Pressable
            // Browsers also report a click at the end of a drag
            onPressIn={() => { dragged.current = false; }}
            onPress={() => { if (!dragged.current) onPress(); }}
            hitSlop={6}
            accessibilityRole="button"
            accessibilityLabel="Open Assistant"
            accessibilityHint="Drag to move it"
          >
            {/* Blinks by lighting up and swelling; fading it would let the yellow header muddy its colours */}
            <View style={styles.tile}>
              <Animated.View style={[styles.ball, { transform: [{ scale: light.interpolate({ inputRange: [0, 1], outputRange: [0.84, 1] }) }] }]}>
                <AssistantSymbol size={BALL} />
                <Animated.View style={[StyleSheet.absoluteFill, styles.flash, { opacity: light }]} />
              </Animated.View>
            </View>
          </Pressable>
        </Animated.View>
      )}
    </View>
  );
}

// Otherwise a browser on a phone scrolls the page instead of moving the symbol
const NO_SCROLL = Platform.OS === 'web' ? ({ touchAction: 'none', userSelect: 'none' } as unknown as ViewStyle) : null;

const styles = StyleSheet.create({
  layer: { bottom: 0, left: 0, position: 'absolute', right: 0, top: 0, zIndex: 50 },
  place: { ...NO_SCROLL, height: SIZE, left: 0, position: 'absolute', top: 0, width: SIZE },
  // Rounded like an app's icon
  tile: { alignItems: 'center', backgroundColor: '#140C33', borderRadius: 11, boxShadow: '0px 3px 10px rgba(20, 12, 51, 0.35)', height: SIZE, justifyContent: 'center', width: SIZE },
  ball: { borderRadius: BALL / 2, boxShadow: '0px 0px 10px rgba(150, 100, 255, 0.8)', height: BALL, width: BALL },
  flash: { backgroundImage: 'radial-gradient(circle at center, rgba(255, 255, 255, 0.9) 0%, rgba(255, 255, 255, 0.35) 45%, rgba(255, 255, 255, 0) 72%)', borderRadius: BALL / 2 },
});
