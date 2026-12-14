import { useEffect, useRef } from 'react';
import { Animated, Easing, Platform, StyleSheet, useWindowDimensions, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { FONT_FAMILY } from './Typography';
import { useLanguage } from '../i18n/LanguageContext';

// A yellow morning: amber before sunrise, the shop's own yellow after it, with the brand greens on top
const AMBER = '#FFB000';
const GOLD = '#FFD60A';
const MARIGOLD = '#FF8A00';
const LEAF = '#1B7F3A';
const FOREST = '#0B4522';

// "Krishi" in the darkest green, "Cart" in the lighter brand green
const LETTERS = [...'KrishiCart'].map((letter, index) => ({ letter, color: index < 6 ? FOREST : LEAF }));
// The app frame is never wider than this, also on wide web screens
const MAX_WIDTH = 480;

// Everything runs on one clock; these are moments on it, in milliseconds
const SLASH_1 = 250;
const SLASH_2 = 430;
const LETTERS_START = 720;
const LETTER_GAP = 50;
const LETTER_MS = 280;
const IMPACT = LETTERS_START + LETTER_GAP * (LETTERS.length - 1) + LETTER_MS;
const SHINE = IMPACT + 420;
const LEAVE = 2950;
const END = 3350;

// Rays of the sunburst: as many as fit with gaps of the same width between them
const RAYS = 12;
const RAY_ANGLES = Array.from({ length: RAYS }, (_, index) => (index * 360) / RAYS);

// Marigold petals and leaves thrown out when the last letter lands: direction in degrees, reach as a share of the width
const BURST = Array.from({ length: 24 }, (_, index) => ({
  angle: index * 15 + (index % 3) * 5,
  reach: [0.72, 0.46, 0.6, 0.38][index % 4],
  size: [18, 12, 15][index % 3],
  color: [MARIGOLD, LEAF, '#FFFFFF', MARIGOLD, '#58A83A'][index % 5],
}));

// Petals and leaves floating down through the whole entry: x and size, start and travel time in ms, sideways drift
const FALLING = [
  { x: 0.05, size: 16, start: 0, ms: 2700, drift: 20, color: MARIGOLD },
  { x: 0.2, size: 11, start: 450, ms: 2500, drift: -16, color: LEAF },
  { x: 0.33, size: 14, start: 900, ms: 2300, drift: 14, color: '#FFFFFF' },
  { x: 0.47, size: 10, start: 150, ms: 2600, drift: -20, color: MARIGOLD },
  { x: 0.6, size: 13, start: 700, ms: 2400, drift: 18, color: LEAF },
  { x: 0.74, size: 15, start: 300, ms: 2600, drift: -14, color: '#FFFFFF' },
  { x: 0.86, size: 11, start: 1000, ms: 2200, drift: 16, color: MARIGOLD },
  { x: 0.94, size: 16, start: 50, ms: 2700, drift: -20, color: LEAF },
];

// KrishiCart entry shown each time the app opens, covering the app while it loads underneath: petals float through an
// amber dawn, two slashes of light cross, the letters of the name slam down one by one, and the last one makes the sun
// burst out bright yellow behind them and throws up petals and leaves. A shine runs over the name, then everything
// rushes forward and fades into the app.
export function SplashIntro({ onDone }: { onDone: () => void }) {
  const { t } = useLanguage();
  const window = useWindowDimensions();
  const width = Math.min(window.width, MAX_WIDTH);
  const height = window.height;
  const clock = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const entry = Animated.timing(clock, { toValue: END, duration: END, easing: Easing.linear, useNativeDriver: Platform.OS !== 'web' });
    entry.start(({ finished }) => {
      if (finished) onDone();
    });
    return () => entry.stop();
  }, [clock, onDone]);

  // Values at given moments, straight lines in between
  const keys = (times: number[], values: number[] | string[]) => clock.interpolate({ inputRange: times, outputRange: values as number[], extrapolate: 'clamp' });
  // One eased move; sampled into short steps because the native driver can't run an easing inside an interpolation
  const move = (start: number, ms: number, from: number, to: number, easing: (value: number) => number) => {
    const steps = Array.from({ length: 13 }, (_, step) => step / 12);
    return keys(steps.map((step) => start + step * ms), steps.map((step) => from + (to - from) * easing(step)));
  };
  const easeOut = Easing.out(Easing.cubic);

  // Big enough to still cover the corners once tilted
  const half = Math.ceil(Math.hypot(width, height) / 2) + 40;
  const sheetWidth = half * 2;
  const rayHalfWidth = half * Math.tan(Math.PI / RAYS / 2);
  const glowSize = width * 1.7;

  const slash = (start: number, angle: string) => (
    <View style={[styles.centre, { transform: [{ rotate: angle }] }]}>
      <Animated.View
        style={[styles.slash, {
          opacity: keys([start, start + 30, start + 200, start + 440], [0, 1, 1, 0]),
          width: sheetWidth,
          transform: [
            { translateX: move(start, 230, -sheetWidth, 0, easeOut) },
            { scaleY: keys([start, start + 200, start + 440], [1, 1.6, 0.1]) },
          ],
        }]}
      />
    </View>
  );

  const ring = (start: number, color: string, size: number) => (
    <Animated.View
      style={[styles.ring, {
        borderColor: color,
        opacity: keys([start - 40, start, start + 560], [0, 0.9, 0]),
        transform: [{ scale: move(start - 40, 600, 0.3, size, easeOut) }],
      }]}
    />
  );

  return (
    // Fades as one picture; without the offscreen part Android would fade each layer by itself and show them through one another
    <Animated.View needsOffscreenAlphaCompositing style={[styles.screen, { opacity: keys([LEAVE, END], [1, 0]) }]}>
      <StatusBar style="dark" />

      {/* Daylight: a yellow disc that shoots out from behind the name until it fills the screen */}
      <View style={styles.centre}>
        <Animated.View
          style={[styles.daylight, {
            borderRadius: half,
            height: sheetWidth,
            opacity: keys([IMPACT - 50, IMPACT - 20], [0, 1]),
            width: sheetWidth,
            transform: [{ scale: move(IMPACT - 50, 480, 0.02, 1, easeOut) }],
          }]}
        />
      </View>

      {/* The sunburst, turning all the time: faint before sunrise, then it jumps forward */}
      <View style={styles.centre}>
        <Animated.View
          style={[styles.point, {
            opacity: keys([0, 500, IMPACT - 40, IMPACT + 150], [0, 0.3, 0.35, 0.85]),
            transform: [
              { rotate: keys([0, IMPACT, IMPACT + 400, END], ['-20deg', '-8deg', '8deg', '24deg'] as string[]) },
              { scale: keys([IMPACT - 40, IMPACT + 90, IMPACT + 400], [1, 1.18, 1.06]) },
            ],
          }]}
        >
          {RAY_ANGLES.map((angle) => (
            <View
              key={angle}
              style={[styles.ray, {
                borderLeftWidth: rayHalfWidth,
                borderRightWidth: rayHalfWidth,
                borderTopWidth: half,
                height: half,
                left: -rayHalfWidth,
                top: -half,
                width: rayHalfWidth * 2,
                transform: [{ rotate: `${angle}deg` }],
              }]}
            />
          ))}
        </Animated.View>
      </View>

      {/* The sun's white heart, which also keeps the name easy to read */}
      <View style={styles.centre}>
        <Animated.View
          style={[styles.glow, {
            borderRadius: glowSize / 2,
            height: glowSize,
            opacity: keys([0, 700, IMPACT - 40, IMPACT + 200], [0, 0.45, 0.5, 1]),
            width: glowSize,
            transform: [{ scale: keys([0, IMPACT - 40, IMPACT + 110, IMPACT + 450, LEAVE], [0.4, 0.65, 1.2, 1, 1.08]) }],
          }]}
        />
      </View>

      {FALLING.map(({ x, size, start, ms, drift, color }) => (
        <Animated.View
          key={x}
          style={[styles.petal, {
            backgroundColor: color,
            borderBottomRightRadius: size,
            borderTopLeftRadius: size,
            height: size,
            left: x * width - size / 2,
            opacity: keys([start, start + 150, start + ms * 0.8, start + ms], [0, 0.95, 0.95, 0]),
            top: 0,
            width: size,
            transform: [
              { translateY: keys([start, start + ms], [-size, height * 0.95]) },
              { translateX: keys([start, start + ms * 0.33, start + ms * 0.66, start + ms], [0, drift, -drift, drift]) },
              { rotate: keys([start, start + ms], ['0deg', drift > 0 ? '420deg' : '-420deg'] as string[]) },
            ],
          }]}
        />
      ))}

      {slash(SLASH_1, '-38deg')}
      {slash(SLASH_2, '32deg')}

      {/* Rings, petals and leaves from the last letter's landing */}
      <View style={styles.centre}>
        {ring(IMPACT, '#FFFFFF', 4.2)}
        {ring(IMPACT + 110, LEAF, 3.2)}
        <View style={styles.point}>
          {BURST.map(({ angle, reach, size, color }) => {
            const radians = (angle * Math.PI) / 180;
            const y = Math.sin(radians) * reach * width;
            return (
              <Animated.View
                key={angle}
                style={[styles.petal, {
                  backgroundColor: color,
                  borderBottomRightRadius: size,
                  borderTopLeftRadius: size,
                  height: size,
                  left: -size / 2,
                  opacity: keys([IMPACT - 30, IMPACT + 20, IMPACT + 900, IMPACT + 1300], [0, 1, 1, 0]),
                  top: -size / 2,
                  width: size,
                  transform: [
                    { translateX: move(IMPACT - 30, 900, 0, Math.cos(radians) * reach * width, easeOut) },
                    { translateY: move(IMPACT - 30, 900, 0, y, easeOut) },
                    // Once thrown, they sink back down
                    { translateY: move(IMPACT + 400, 900, 0, 70, Easing.in(Easing.quad)) },
                    { rotate: keys([IMPACT - 30, IMPACT + 1300], [`${angle}deg`, `${angle + (angle % 2 === 0 ? 400 : -400)}deg`] as string[]) },
                  ],
                }]}
              />
            );
          })}
        </View>
      </View>

      {/* The name and tagline shake with the last letter, and rush forward at the end, gone before the app shows through */}
      <Animated.View
        style={[styles.centre, {
          opacity: keys([LEAVE - 100, LEAVE + 80], [1, 0]),
          transform: [
            { translateX: keys([IMPACT - 40, IMPACT, IMPACT + 50, IMPACT + 100, IMPACT + 150, IMPACT + 210], [0, -8, 7, -4, 2, 0]) },
            { translateY: keys([IMPACT - 40, IMPACT, IMPACT + 60, IMPACT + 120, IMPACT + 190], [0, 6, -4, 2, 0]) },
            { scale: keys([IMPACT + 200, LEAVE - 100, LEAVE + 80], [1, 1.03, 1.25]) },
          ],
        }]}
      >
        <View accessible accessibilityLabel="KrishiCart" style={styles.nameRow}>
          {LETTERS.map(({ letter, color }, index) => {
            const start = LETTERS_START + index * LETTER_GAP;
            const shine = SHINE + index * 45;
            // Fits the ten letters on one line at every phone width
            const size = { fontSize: width * 0.175, lineHeight: width * 0.26 };
            return (
              <Animated.View
                key={index}
                style={[styles.letterBox, {
                  opacity: keys([start, start + 100], [0, 1]),
                  transform: [
                    { translateY: keys([shine, shine + 110, shine + 260], [0, -10, 0]) },
                    { scale: keys([start, start + LETTER_MS * 0.6, start + LETTER_MS * 0.8, start + LETTER_MS], [3.4, 0.9, 1.07, 1]) },
                  ],
                }]}
              >
                <Animated.Text allowFontScaling={false} style={[styles.letter, size, { color }]}>{letter}</Animated.Text>
                {/* A golden copy that lights up for a moment, so a shine runs along the name */}
                <Animated.Text
                  allowFontScaling={false}
                  style={[styles.letter, styles.letterShine, size, { opacity: keys([shine, shine + 110, shine + 300], [0, 1, 0]) }]}
                >
                  {letter}
                </Animated.Text>
              </Animated.View>
            );
          })}
        </View>

        <Animated.View
          style={[styles.taglinePill, {
            maxWidth: width * 0.92,
            opacity: keys([IMPACT + 220, IMPACT + 320], [0, 1]),
            transform: [{ scale: move(IMPACT + 220, 420, 0.4, 1, Easing.out(Easing.back(1.8))) }],
          }]}
        >
          <Animated.Text style={styles.tagline}>{t('Farm & building supplies, delivered')}</Animated.Text>
        </Animated.View>

        <Animated.Text
          style={[styles.place, {
            maxWidth: width * 0.92,
            opacity: keys([IMPACT + 420, IMPACT + 620], [0, 1]),
            transform: [{ translateY: move(IMPACT + 420, 380, 16, 0, easeOut) }],
          }]}
        >
          {t('Namma Hubli-Dharwad')}
        </Animated.Text>
      </Animated.View>

      {/* Soft flash where the slashes meet */}
      <Animated.View style={[StyleSheet.absoluteFill, styles.flash, { opacity: keys([SLASH_2 + 160, SLASH_2 + 230, SLASH_2 + 500], [0, 0.35, 0]) }]} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  // The plain colour is only seen where gradients aren't supported
  screen: {
    ...StyleSheet.absoluteFill,
    backgroundColor: AMBER,
    backgroundImage: `linear-gradient(to bottom, ${AMBER} 10%, #FFC61A 50%, ${AMBER} 90%)`,
    overflow: 'hidden',
    zIndex: 100,
  },
  centre: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  daylight: { backgroundColor: GOLD, flexShrink: 0 },
  glow: {
    backgroundImage: 'radial-gradient(circle at center, rgba(255, 255, 255, 0.95) 0%, rgba(255, 251, 220, 0.75) 26%, rgba(255, 240, 130, 0.35) 48%, rgba(255, 232, 74, 0) 70%)',
    flexShrink: 0,
  },
  // A spot without size, for placing things around the middle of the screen
  point: { height: 0, position: 'absolute', width: 0 },
  // A long triangle with its tip in the middle of the screen, made of a border between two see-through ones
  ray: {
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
    borderStyle: 'solid',
    borderTopColor: '#FFEE7A',
    position: 'absolute',
    transformOrigin: '50% 100%',
  },
  // Two opposite corners rounded off make a petal or a leaf
  petal: { position: 'absolute' },
  slash: {
    backgroundImage: 'linear-gradient(to right, transparent, #FFFFFF 30%, #FFFFFF 70%, transparent)',
    borderRadius: 3,
    boxShadow: '0px 0px 22px 3px rgba(255, 255, 255, 0.7)',
    flexShrink: 0,
    height: 5,
  },
  ring: { borderRadius: 70, borderWidth: 3, height: 140, position: 'absolute', width: 140 },
  nameRow: { alignItems: 'center', flexDirection: 'row', justifyContent: 'center' },
  letterBox: { marginHorizontal: -14 },
  // The padding leaves room for the shadow, which Android clips at the edge of the text; letterBox takes the space back
  letter: {
    fontFamily: FONT_FAMILY,
    fontWeight: '900',
    paddingHorizontal: 14,
    textShadowColor: 'rgba(150, 90, 0, 0.35)',
    textShadowOffset: { width: 0, height: 4 },
    textShadowRadius: 6,
  },
  letterShine: { color: '#FFB800', left: 0, position: 'absolute', top: 0 },
  taglinePill: { backgroundColor: FOREST, borderRadius: 22, marginTop: 10, paddingHorizontal: 18, paddingVertical: 9 },
  tagline: { color: GOLD, fontFamily: FONT_FAMILY, fontSize: 15, fontWeight: '700', letterSpacing: 0.3, textAlign: 'center' },
  place: { color: FOREST, fontFamily: FONT_FAMILY, fontSize: 20, fontWeight: '800', letterSpacing: 0.3, marginTop: 12, textAlign: 'center' },
  flash: { backgroundColor: '#FFFFFF' },
});
