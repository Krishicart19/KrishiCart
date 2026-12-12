import React, { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Image, Platform, StyleSheet, View } from 'react-native';
import type { HostInstance } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';

const FLY_MS = 650;
const SIZE = 56;
const useNativeDriver = Platform.OS !== 'web';

type Flight = { key: number; imageUrl?: string; from: { x: number; y: number }; to: { x: number; y: number } };

type FlyToCartContextType = {
  // The cart bar registers its icon as the landing spot
  setCartTarget: (view: HostInstance | null) => void;
  // Sends a copy of the product's picture from `source` into the cart bar
  flyToCart: (source: HostInstance | null, imageUrl?: string) => void;
};

const FlyToCartContext = createContext<FlyToCartContextType | null>(null);

type Rect = { x: number; y: number; width: number; height: number };
const measure = (view: HostInstance): Promise<Rect> =>
  new Promise((resolve) => view.measureInWindow((x, y, width, height) => resolve({ x, y, width, height })));

// `targetVisible` is false while a page without the cart bar is open; the picture then doesn't fly to a cart you can't see
export function FlyToCartProvider({ targetVisible, children }: { targetVisible: boolean; children: React.ReactNode }) {
  const rootRef = useRef<HostInstance>(null);
  const targetRef = useRef<HostInstance | null>(null);
  const [flights, setFlights] = useState<Flight[]>([]);
  const nextKey = useRef(0);

  const setCartTarget = useCallback((view: HostInstance | null) => { targetRef.current = view; }, []);

  const flyToCart = useCallback(async (source: HostInstance | null, imageUrl?: string) => {
    const target = targetRef.current;
    if (!source || !target || !rootRef.current || !targetVisible) return;
    const [root, from, to] = await Promise.all([measure(rootRef.current), measure(source), measure(target)]);
    // A cart icon outside the visible area has nowhere visible to land
    if (to.width === 0 || to.y + to.height < root.y) return;

    // Centre points, relative to this provider's own box
    const centre = (rect: Rect) => ({ x: rect.x - root.x + rect.width / 2, y: rect.y - root.y + rect.height / 2 });
    const key = nextKey.current++;
    setFlights((current) => [...current, { key, imageUrl, from: centre(from), to: centre(to) }]);
  }, [targetVisible]);

  const finish = useCallback((key: number) => setFlights((current) => current.filter((flight) => flight.key !== key)), []);

  const value = useMemo(() => ({ setCartTarget, flyToCart }), [setCartTarget, flyToCart]);

  return (
    <FlyToCartContext.Provider value={value}>
      <View ref={rootRef} style={styles.root} collapsable={false}>
        {children}
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          {flights.map((flight) => <FlyingItem key={flight.key} flight={flight} onDone={finish} />)}
        </View>
      </View>
    </FlyToCartContext.Provider>
  );
}

// The picture travels on a curve (sideways movement eases out, upward movement eases in), shrinking and fading into the cart
function FlyingItem({ flight, onDone }: { flight: Flight; onDone: (key: number) => void }) {
  const progressX = useRef(new Animated.Value(0)).current;
  const progressY = useRef(new Animated.Value(0)).current;

  React.useEffect(() => {
    Animated.parallel([
      Animated.timing(progressX, { toValue: 1, duration: FLY_MS, easing: Easing.out(Easing.quad), useNativeDriver }),
      Animated.timing(progressY, { toValue: 1, duration: FLY_MS, easing: Easing.in(Easing.quad), useNativeDriver }),
    ]).start(() => onDone(flight.key));
  }, [progressX, progressY, flight.key, onDone]);

  const style = {
    left: flight.from.x - SIZE / 2,
    top: flight.from.y - SIZE / 2,
    opacity: progressY.interpolate({ inputRange: [0, 0.8, 1], outputRange: [1, 0.9, 0] }),
    transform: [
      { translateX: progressX.interpolate({ inputRange: [0, 1], outputRange: [0, flight.to.x - flight.from.x] }) },
      { translateY: progressY.interpolate({ inputRange: [0, 1], outputRange: [0, flight.to.y - flight.from.y] }) },
      { scale: progressX.interpolate({ inputRange: [0, 1], outputRange: [1, 0.3] }) },
    ],
  };

  return (
    <Animated.View style={[styles.flying, style]}>
      {flight.imageUrl
        ? <Image source={{ uri: flight.imageUrl }} style={styles.image} resizeMode="contain" />
        : <MaterialCommunityIcons name="package-variant" size={28} color="#1B7F3A" />}
    </Animated.View>
  );
}

// Optional by design: outside the provider, adding to cart simply doesn't animate
export function useFlyToCart() {
  return useContext(FlyToCartContext);
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flying: {
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderColor: '#FFC107',
    borderRadius: SIZE / 2,
    borderWidth: 2,
    boxShadow: '0px 6px 16px rgba(23, 59, 43, 0.25)',
    height: SIZE,
    justifyContent: 'center',
    overflow: 'hidden',
    position: 'absolute',
    width: SIZE,
  },
  image: { height: '100%', width: '100%' },
});
