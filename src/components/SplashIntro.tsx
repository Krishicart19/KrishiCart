import { useEffect, useRef } from 'react';
import { Animated, Easing, Platform, StyleSheet, useWindowDimensions, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { FONT_FAMILY } from './Typography';
import { useLanguage } from '../i18n/LanguageContext';

// Only three colours: the shop's yellow, white light, and the dark green of its texts
const YELLOW = '#FFD60A';
const GREEN = '#173B2B';

const LETTERS = [...'KrishiCart'];
// The app frame is never wider than this, also on wide web screens
const MAX_WIDTH = 480;

// Everything runs on one clock; these are moments on it, in milliseconds
const SLASH_1 = 150;
const SLASH_2 = 330;
const LETTERS_START = 560;
const LETTER_GAP = 45;
const LETTER_MS = 420;
const NAME_DONE = LETTERS_START + LETTER_GAP * (LETTERS.length - 1) + LETTER_MS;
const LEAVE = 2500;
const END = 2850;

// KrishiCart entry shown each time the app opens, covering the app while it loads underneath: on plain yellow two slashes
// of light cross, the letters of the name rise into place one after another with a soft light behind them, a line draws
// itself under the name and the tagline follows. Then it all fades into the app.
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
  const move = (start: number, ms: number, from: number, to: number, easing = Easing.out(Easing.cubic)) => {
    const steps = Array.from({ length: 13 }, (_, step) => step / 12);
    return keys(steps.map((step) => start + step * ms), steps.map((step) => from + (to - from) * easing(step)));
  };

  // Long enough to reach past the corners once tilted
  const slashLength = Math.ceil(Math.hypot(width, window.height)) + 80;
  const lightSize = width * 1.8;

  const slash = (start: number, angle: string) => (
    <View style={[styles.centre, { transform: [{ rotate: angle }] }]}>
      <Animated.View
        style={[styles.slash, {
          opacity: keys([start, start + 30, start + 200, start + 440], [0, 1, 1, 0]),
          width: slashLength,
          transform: [{ translateX: move(start, 230, -slashLength, 0) }, { scaleY: keys([start, start + 200, start + 440], [1, 1.4, 0.1]) }],
        }]}
      />
    </View>
  );
  const rise = (start: number) => ({ opacity: keys([start, start + 260], [0, 1]), transform: [{ translateY: move(start, 380, 12, 0) }] });

  return (
    // Fades as one picture; without the offscreen part Android would fade each layer by itself and show them through one another
    <Animated.View needsOffscreenAlphaCompositing style={[styles.screen, { opacity: keys([LEAVE, END], [1, 0]) }]}>
      <StatusBar style="dark" />

      <View style={styles.centre}>
        <Animated.View
          style={[styles.light, {
            borderRadius: lightSize / 2,
            height: lightSize,
            opacity: keys([SLASH_2, NAME_DONE], [0, 1]),
            width: lightSize,
            transform: [{ scale: move(SLASH_2, LEAVE - SLASH_2, 0.6, 1.1) }],
          }]}
        />
      </View>

      {slash(SLASH_1, '-38deg')}
      {slash(SLASH_2, '32deg')}

      {/* Gone before the app shows through */}
      <Animated.View style={[styles.centre, { opacity: keys([LEAVE - 100, LEAVE + 80], [1, 0]) }]}>
        <View accessible accessibilityLabel="KrishiCart" style={styles.nameRow}>
          {LETTERS.map((letter, index) => {
            const start = LETTERS_START + index * LETTER_GAP;
            return (
              <Animated.Text
                key={index}
                allowFontScaling={false}
                // Fits the ten letters on one line at every phone width
                style={[styles.letter, {
                  fontSize: width * 0.165,
                  lineHeight: width * 0.22,
                  opacity: keys([start, start + 200], [0, 1]),
                  transform: [{ translateY: move(start, LETTER_MS, width * 0.12, 0, Easing.out(Easing.back(1.6))) }],
                }]}
              >
                {letter}
              </Animated.Text>
            );
          })}
        </View>

        <Animated.View style={[styles.line, { width: width * 0.3, transform: [{ scaleX: move(NAME_DONE - 150, 450, 0, 1) }] }]} />
        <Animated.Text style={[styles.tagline, { maxWidth: width * 0.9 }, rise(NAME_DONE)]}>{t('Farm & building supplies, delivered')}</Animated.Text>
        <Animated.Text style={[styles.place, { maxWidth: width * 0.9 }, rise(NAME_DONE + 180)]}>{t('Namma Hubli-Dharwad')}</Animated.Text>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  screen: { ...StyleSheet.absoluteFill, backgroundColor: YELLOW, overflow: 'hidden', zIndex: 100 },
  centre: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  light: { backgroundImage: 'radial-gradient(circle at center, rgba(255, 255, 255, 0.7) 0%, rgba(255, 255, 255, 0.3) 35%, rgba(255, 255, 255, 0) 70%)', flexShrink: 0 },
  slash: {
    backgroundImage: 'linear-gradient(to right, transparent, #FFFFFF 30%, #FFFFFF 70%, transparent)',
    borderRadius: 3,
    boxShadow: '0px 0px 20px 2px rgba(255, 255, 255, 0.6)',
    flexShrink: 0,
    height: 4,
  },
  nameRow: { flexDirection: 'row', justifyContent: 'center' },
  letter: { color: GREEN, fontFamily: FONT_FAMILY, fontWeight: '900' },
  line: { backgroundColor: GREEN, borderRadius: 2, height: 3, marginTop: 6 },
  tagline: { color: GREEN, fontFamily: FONT_FAMILY, fontSize: 16, fontWeight: '600', marginTop: 16, textAlign: 'center' },
  place: { color: GREEN, fontFamily: FONT_FAMILY, fontSize: 15, fontWeight: '800', letterSpacing: 0.4, marginTop: 6, textAlign: 'center' },
});
