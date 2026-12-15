import { useEffect, useRef } from 'react';
import { Animated, Easing, Platform, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { FONT_FAMILY } from './Typography';
import { useLanguage } from '../i18n/LanguageContext';

// The shop's colours: its yellow, the dark green of its texts and the logo's lighter green for "Cart"
const YELLOW = '#FFD60A';
const GREEN = '#173B2B';
const LOGO_GREEN = '#1B7F3A';

const LETTERS = [...'KrishiCart'];
// "Cart" starts at this letter
const CART_FROM = 6;
// The app frame is never wider than this, also on wide web screens
const MAX_WIDTH = 480;

// Everything runs on one clock; these are moments on it, in milliseconds
const LETTERS_IN = 200;
const IN_GAP = 55;
const IN_MS = 750;
const TAGLINE = 1200;
const PLACE = 1400;
// The finished name holds still for a second before it leaves
const LETTERS_OUT = 3350;
const OUT_GAP = 28;
const OUT_MS = 420;
const LEAVE = 3800;
const END = 4150;

// KrishiCart entry shown each time the app opens, covering the app while it loads underneath. Only the name, no logo:
// each letter rises into place out of its own window, one after another, the tagline and the place label under it follow, it all holds still for a second,
// and at the end the letters slide up and away in the same order while the screen fades into the app.
export function SplashIntro({ onDone }: { onDone: () => void }) {
  const { t } = useLanguage();
  const window = useWindowDimensions();
  const width = Math.min(window.width, MAX_WIDTH);
  const clock = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const entry = Animated.timing(clock, { toValue: END, duration: END, easing: Easing.linear, useNativeDriver: Platform.OS !== 'web' });
    entry.start(({ finished }) => {
      if (finished) onDone();
    });
    return () => entry.stop();
  }, [clock, onDone]);

  // Values at given moments, straight lines in between
  const keys = (times: number[], values: number[]) => clock.interpolate({ inputRange: times, outputRange: values, extrapolate: 'clamp' });
  // One eased move; sampled into short steps because the native driver can't run an easing inside an interpolation
  const steps = Array.from({ length: 13 }, (_, step) => step / 12);
  const move = (start: number, ms: number, from: number, to: number, easing = Easing.out(Easing.cubic)) =>
    keys(steps.map((step) => start + step * ms), steps.map((step) => from + (to - from) * easing(step)));

  // Fits the ten letters on one line at every phone width
  const nameSize = Math.round(width * 0.165);
  const nameLine = Math.round(nameSize * 1.28);

  const rise = (start: number) => ({
    opacity: keys([start, start + 320, LETTERS_OUT, LETTERS_OUT + 250], [0, 1, 1, 0]),
    transform: [{ translateY: move(start, 450, 10, 0) }],
  });

  return (
    // Fades as one picture; without the offscreen part Android would fade each layer by itself and show them through one another
    <Animated.View needsOffscreenAlphaCompositing style={[styles.screen, { opacity: keys([LEAVE, END], [1, 0]) }]}>
      <StatusBar style="dark" />

      <View style={styles.centre}>
        <View accessible accessibilityLabel="KrishiCart" style={styles.nameRow}>
          {LETTERS.map((letter, index) => (
            // Each letter's window: it rises in from below and leaves upwards, never seen outside it
            <View key={index} style={{ height: nameLine, overflow: 'hidden' }}>
              <Animated.View style={{ transform: [{ translateY: move(LETTERS_OUT + index * OUT_GAP, OUT_MS, 0, -nameLine, Easing.in(Easing.cubic)) }] }}>
                <Animated.Text
                  allowFontScaling={false}
                  style={[styles.letter, {
                    color: index < CART_FROM ? GREEN : LOGO_GREEN,
                    fontSize: nameSize,
                    lineHeight: nameLine,
                    transform: [{ translateY: move(LETTERS_IN + index * IN_GAP, IN_MS, nameLine, 0, Easing.out(Easing.exp)) }],
                  }]}
                >
                  {letter}
                </Animated.Text>
              </Animated.View>
            </View>
          ))}
        </View>

        <Animated.Text style={[styles.tagline, { maxWidth: width * 0.88 }, rise(TAGLINE)]}>{t('Farm & building supplies, delivered')}</Animated.Text>

        {/* Right under the tagline */}
        <Animated.View style={[styles.placePill, rise(PLACE)]}>
          <Ionicons name="location-sharp" size={14} color={GREEN} />
          <Animated.Text style={styles.place}>{t('Namma Hubli-Dharwad')}</Animated.Text>
        </Animated.View>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  screen: { ...StyleSheet.absoluteFill, backgroundColor: YELLOW, backgroundImage: 'radial-gradient(circle at 50% 45%, #FFE45C 0%, #FFD60A 60%)', overflow: 'hidden', zIndex: 100 },
  centre: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  nameRow: { flexDirection: 'row', justifyContent: 'center' },
  letter: { fontFamily: FONT_FAMILY, fontWeight: '900', letterSpacing: -0.5 },
  tagline: { color: GREEN, fontFamily: FONT_FAMILY, fontSize: 12, fontWeight: '700', letterSpacing: 1.8, marginTop: 10, opacity: 0.8, textAlign: 'center', textTransform: 'uppercase' },
  placePill: { alignItems: 'center', backgroundColor: 'rgba(255, 255, 255, 0.45)', borderRadius: 999, flexDirection: 'row', gap: 5, marginTop: 14, paddingHorizontal: 12, paddingVertical: 6 },
  place: { color: GREEN, fontFamily: FONT_FAMILY, fontSize: 13, fontWeight: '700', letterSpacing: 0.3 },
});
