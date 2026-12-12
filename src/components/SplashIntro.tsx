import { useEffect, useRef } from 'react';
import { Animated, Easing, Platform, StyleSheet, View } from 'react-native';
import { FONT_FAMILY } from './Typography';
import { useLanguage } from '../i18n/LanguageContext';
import { StatusBar } from 'expo-status-bar';
import { MaterialCommunityIcons } from '@expo/vector-icons';

const GREEN = '#1B7F3A';
const YELLOW = '#FFD60A';
// Text on the yellow screen
const DARK_GREEN = '#173B2B';
// How long the finished logo stays shown (while the loading bar fills) before the intro leaves
const HOLD_MS = 1000;
const BADGE_SIZE = 124;
const SPEED_LINES = [{ top: 22, width: 46 }, { top: 40, width: 64 }, { top: 58, width: 38 }];
// Sparks fly out from the badge in these directions (degrees) as it opens
const SPARK_ANGLES = [-90, -30, 30, 90, 150, 210];
const useNativeDriver = Platform.OS !== 'web';

// KrishiCart logo entry shown each time the app opens. It covers the app while that loads underneath:
// a cart races in from the left trailing speed lines and brakes in the centre, the green badge bursts open behind it
// with a ring and sparks (the cart turning yellow on green), the name rises into view word by word, the tagline and
// a loading bar appear, then the logo zooms gently as the intro fades out and calls onDone.
export function SplashIntro({ onDone }: { onDone: () => void }) {
  const { t } = useLanguage();
  const drive = useRef(new Animated.Value(0)).current;
  const tilt = useRef(new Animated.Value(0)).current;
  const badge = useRef(new Animated.Value(0)).current;
  const burst = useRef(new Animated.Value(0)).current;
  const krishi = useRef(new Animated.Value(0)).current;
  const cart = useRef(new Animated.Value(0)).current;
  const taglineIn = useRef(new Animated.Value(0)).current;
  const progress = useRef(new Animated.Value(0)).current;
  const exit = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const entry = Animated.sequence([
      Animated.delay(150),
      // Drive in, leaning back while speeding, then lurch forward when braking and rock back level
      Animated.parallel([
        Animated.timing(drive, { toValue: 1, duration: 650, easing: Easing.out(Easing.cubic), useNativeDriver }),
        Animated.sequence([
          Animated.timing(tilt, { toValue: -1, duration: 250, useNativeDriver }),
          Animated.timing(tilt, { toValue: 1, duration: 300, easing: Easing.out(Easing.quad), delay: 150, useNativeDriver }),
        ]),
      ]),
      Animated.parallel([
        Animated.spring(tilt, { toValue: 0, friction: 4, tension: 120, useNativeDriver }),
        Animated.spring(badge, { toValue: 1, friction: 5, tension: 70, useNativeDriver }),
        Animated.timing(burst, { toValue: 1, duration: 650, easing: Easing.out(Easing.quad), useNativeDriver }),
        Animated.stagger(140, [
          Animated.timing(krishi, { toValue: 1, duration: 420, easing: Easing.out(Easing.back(1.6)), delay: 200, useNativeDriver }),
          Animated.timing(cart, { toValue: 1, duration: 420, easing: Easing.out(Easing.back(1.6)), delay: 200, useNativeDriver }),
        ]),
      ]),
      Animated.timing(taglineIn, { toValue: 1, duration: 320, easing: Easing.out(Easing.cubic), useNativeDriver }),
      Animated.timing(progress, { toValue: 1, duration: HOLD_MS, easing: Easing.inOut(Easing.cubic), useNativeDriver }),
      Animated.timing(exit, { toValue: 1, duration: 450, easing: Easing.in(Easing.quad), useNativeDriver }),
    ]);
    entry.start(({ finished }) => {
      if (finished) onDone();
    });
    return () => entry.stop();
  }, [drive, tilt, badge, burst, krishi, cart, taglineIn, progress, exit, onDone]);

  // The two cart colours cross-fade as the badge opens: dark green on the yellow screen, yellow on the green badge
  const onBadge = badge.interpolate({ inputRange: [0, 0.4], outputRange: [0, 1], extrapolate: 'clamp' });

  return (
    <Animated.View style={[styles.screen, { opacity: exit.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }) }]}>
      <StatusBar style="dark" />
      <View style={styles.glow} />

      <Animated.View style={[styles.logo, { transform: [{ scale: exit.interpolate({ inputRange: [0, 1], outputRange: [1, 1.15] }) }] }]}>
        <View style={styles.badgeArea}>
          {/* One ring and a ring of sparks burst out as the badge opens */}
          <Animated.View
            style={[styles.ring, {
              opacity: burst.interpolate({ inputRange: [0, 0.15, 1], outputRange: [0, 0.6, 0] }),
              transform: [{ scale: burst.interpolate({ inputRange: [0, 1], outputRange: [0.8, 2.1] }) }],
            }]}
          />
          {SPARK_ANGLES.map((angle) => {
            const radians = (angle * Math.PI) / 180;
            return (
              <Animated.View
                key={angle}
                style={[styles.spark, {
                  opacity: burst.interpolate({ inputRange: [0, 0.1, 0.7, 1], outputRange: [0, 1, 1, 0] }),
                  transform: [
                    { translateX: burst.interpolate({ inputRange: [0, 1], outputRange: [0, Math.cos(radians) * 105] }) },
                    { translateY: burst.interpolate({ inputRange: [0, 1], outputRange: [0, Math.sin(radians) * 105] }) },
                    { scale: burst.interpolate({ inputRange: [0, 1], outputRange: [1, 0.3] }) },
                  ],
                }]}
              />
            );
          })}

          <Animated.View
            style={[styles.badge, {
              opacity: badge.interpolate({ inputRange: [0, 0.2, 1], outputRange: [0, 1, 1] }),
              transform: [
                { scale: badge },
                { rotate: badge.interpolate({ inputRange: [0, 1], outputRange: ['-45deg', '0deg'] }) },
              ],
            }]}
          />

          <Animated.View
            style={{
              transform: [
                { translateX: drive.interpolate({ inputRange: [0, 1], outputRange: [-320, 0] }) },
                { rotate: tilt.interpolate({ inputRange: [-1, 1], outputRange: ['-8deg', '10deg'] }) },
              ],
            }}
          >
            {/* Speed lines trail behind while driving and fade as the cart stops */}
            {SPEED_LINES.map((line) => (
              <Animated.View
                key={line.top}
                style={[styles.speedLine, {
                  top: line.top,
                  width: line.width,
                  opacity: drive.interpolate({ inputRange: [0, 0.6, 1], outputRange: [0.9, 0.7, 0] }),
                  transform: [{ scaleX: drive.interpolate({ inputRange: [0, 1], outputRange: [1.4, 0.2] }) }],
                }]}
              />
            ))}
            <View>
              <Animated.View style={{ opacity: onBadge.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }) }}>
                <MaterialCommunityIcons name="cart" size={72} color={DARK_GREEN} />
              </Animated.View>
              <Animated.View style={[StyleSheet.absoluteFill, { opacity: onBadge }]}>
                <MaterialCommunityIcons name="cart" size={72} color={YELLOW} />
              </Animated.View>
            </View>
          </Animated.View>
        </View>

        {/* Each word rises into view from behind an invisible line */}
        <View style={styles.nameRow}>
          {[{ word: 'Krishi', value: krishi, accent: false }, { word: 'Cart', value: cart, accent: true }].map(({ word, value, accent }) => (
            <View key={word} style={styles.wordMask}>
              <Animated.Text
                style={[styles.name, accent && styles.nameAccent, {
                  opacity: value,
                  transform: [{ translateY: value.interpolate({ inputRange: [0, 1], outputRange: [48, 0] }) }],
                }]}
              >
                {word}
              </Animated.Text>
            </View>
          ))}
        </View>

        <Animated.Text
          style={[styles.tagline, {
            opacity: taglineIn,
            transform: [{ translateY: taglineIn.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }],
          }]}
        >
          {t('Farm & building supplies, delivered')}
        </Animated.Text>

        <Animated.View style={[styles.progressTrack, { opacity: taglineIn }]}>
          <Animated.View style={[styles.progressFill, { transform: [{ scaleX: progress }] }]} />
        </Animated.View>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  screen: { bottom: 0, left: 0, position: 'absolute', right: 0, top: 0, alignItems: 'center', backgroundColor: YELLOW, justifyContent: 'center', overflow: 'hidden', zIndex: 100 },
  glow: { backgroundColor: 'rgba(255, 255, 255, 0.35)', borderRadius: 220, height: 440, position: 'absolute', width: 440 },
  logo: { alignItems: 'center' },
  // The badge's footprint; the ring, sparks and cart are centred on it
  badgeArea: { alignItems: 'center', height: BADGE_SIZE, justifyContent: 'center', width: BADGE_SIZE },
  badge: { backgroundColor: GREEN, borderRadius: 32, boxShadow: '0px 10px 28px rgba(0, 0, 0, 0.28)', elevation: 10, height: BADGE_SIZE, position: 'absolute', width: BADGE_SIZE },
  ring: { borderColor: GREEN, borderRadius: 40, borderWidth: 3, height: BADGE_SIZE, position: 'absolute', width: BADGE_SIZE },
  spark: { backgroundColor: GREEN, borderRadius: 4, height: 8, position: 'absolute', width: 8 },
  speedLine: { backgroundColor: DARK_GREEN, borderRadius: 2, height: 4, position: 'absolute', right: '100%', marginRight: 6, transformOrigin: 'right' },
  // Baseline alignment keeps the smaller "Cart" sitting on the same line as "Krishi"
  nameRow: { alignItems: 'baseline', flexDirection: 'row', marginTop: 26 },
  // Clips each word so it appears to rise from behind a line rather than fade in from nowhere
  wordMask: { overflow: 'hidden', paddingHorizontal: 1 },
  name: { fontFamily: FONT_FAMILY, color: DARK_GREEN, fontSize: 38, fontWeight: '800', letterSpacing: 0.5 },
  // A little smaller than "Krishi", the same proportion as the Home header logo (16 / 22)
  nameAccent: { color: GREEN, fontSize: 28 },
  // Dark green at 85%, as a colour so it doesn't clash with the fade-in opacity
  tagline: { fontFamily: FONT_FAMILY, color: 'rgba(23, 59, 43, 0.85)', fontSize: 14, marginTop: 8 },
  progressTrack: { backgroundColor: 'rgba(23, 59, 43, 0.15)', borderRadius: 2, height: 4, marginTop: 22, overflow: 'hidden', width: 140 },
  // Grows from the left edge as the intro finishes
  progressFill: { backgroundColor: GREEN, borderRadius: 2, height: 4, transformOrigin: 'left', width: 140 },
});
