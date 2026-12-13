import { useEffect, useRef } from 'react';
import { Animated, Easing, Platform, StyleSheet, useWindowDimensions, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { FONT_FAMILY } from './Typography';
import { useLanguage } from '../i18n/LanguageContext';

// One family of colours from night to sunrise, each blending into the next: deep green, lime, gold, cream
const NIGHT = '#05170E';
const LIME = '#A8D84A';
const GOLD = '#FFD60A';
const CREAM = '#FFFBE6';

// White warms into cream through "Krishi", and yellow deepens into gold through "Cart"
const LETTERS = [
  { letter: 'K', color: '#FFFFFF' },
  { letter: 'r', color: '#FFFEF6' },
  { letter: 'i', color: '#FFFCEA' },
  { letter: 's', color: '#FFFADC' },
  { letter: 'h', color: '#FFF7CB' },
  { letter: 'i', color: '#FFF3B5' },
  { letter: 'C', color: '#FFE34D' },
  { letter: 'a', color: '#FFDB2B' },
  { letter: 'r', color: '#FFD20F' },
  { letter: 't', color: '#FFC800' },
];
// The app frame is never wider than this, also on wide web screens
const MAX_WIDTH = 480;
// Leaning angle of the cut the screen finally splits along
const CUT_ANGLE = '-14deg';

// Everything runs on one clock; these are moments on it, in milliseconds
const SLASH_1 = 250;
const SLASH_2 = 430;
const LETTERS_START = 720;
const LETTER_GAP = 50;
const LETTER_MS = 280;
const IMPACT = LETTERS_START + LETTER_GAP * (LETTERS.length - 1) + LETTER_MS;
const SHINE = IMPACT + 420;
const SPLIT = 2950;
const END = 3500;

// Sunbeams behind the name: direction in degrees and width. Each is three strips inside one another, so its sides look soft
const BEAMS = Array.from({ length: 14 }, (_, index) => index).flatMap((index) =>
  (index % 2 === 0 ? [44, 30, 16] : [24, 15, 7]).map((width) => ({ angle: (index * 360) / 14, width })));

// Sparks thrown out when the last letter lands: direction in degrees, reach as a share of the width
const SPARKS = Array.from({ length: 18 }, (_, index) => ({
  angle: (index * 360) / 18 + (index % 3) * 6,
  reach: [0.62, 0.42, 0.54][index % 3],
  size: [5, 4, 3][index % 3],
  color: [GOLD, LIME, CREAM][index % 3],
}));

// Fireflies drifting up through the whole entry: x and size, start and travel time in ms, sideways drift
const FIREFLIES = [
  { x: 0.07, size: 4, start: 0, ms: 2300, drift: 18 },
  { x: 0.17, size: 3, start: 500, ms: 2200, drift: -14 },
  { x: 0.26, size: 5, start: 900, ms: 2000, drift: 12 },
  { x: 0.36, size: 3, start: 200, ms: 2500, drift: -18 },
  { x: 0.45, size: 4, start: 1100, ms: 1800, drift: 16 },
  { x: 0.55, size: 3, start: 350, ms: 2300, drift: -12 },
  { x: 0.64, size: 5, start: 750, ms: 2100, drift: 18 },
  { x: 0.74, size: 3, start: 50, ms: 2400, drift: -16 },
  { x: 0.83, size: 4, start: 1000, ms: 1900, drift: 14 },
  { x: 0.93, size: 3, start: 600, ms: 2200, drift: -18 },
];

// KrishiCart entry shown each time the app opens, covering the app while it loads underneath: fireflies rise in a
// deep green night, two slashes of light cross, the letters of the name slam down one by one, and the last one sets
// off sparks and a sunrise behind them. A shine runs over the name, then the screen is cut in two along a golden
// edge and slides apart to show the app.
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
  const partEasing = Easing.in(Easing.cubic);
  const contentOpacity = keys([SPLIT - 60, SPLIT + 130], [1, 0]);
  // The sunrise: a hint of light at first, full once the name has landed
  const dawn = keys([0, 700, IMPACT - 40, IMPACT + 350], [0, 0.2, 0.3, 1]);
  const sunSize = width * 1.9;
  const beamLength = width * 0.95;

  const slash = (start: number, angle: string, color: string, glow: string) => (
    <View style={[styles.centre, { transform: [{ rotate: angle }] }]}>
      <Animated.View
        style={[styles.slash, {
          backgroundImage: `linear-gradient(to right, transparent, ${glow} 30%, ${color} 50%, ${glow} 70%, transparent)`,
          boxShadow: `0px 0px 26px 2px ${glow}66`,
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

  return (
    <View style={styles.screen}>
      <StatusBar style="light" />

      {/* The night itself, in two halves that meet along the final cut. Dawn brightens the edges where they meet */}
      <View style={[styles.centre, { transform: [{ rotate: CUT_ANGLE }] }]}>
        {(['top', 'bottom'] as const).map((side) => {
          const towardsCut = side === 'top' ? 'to bottom' : 'to top';
          return (
            <Animated.View
              key={side}
              style={[styles.half, side === 'top' && styles.halfTop, {
                backgroundImage: `linear-gradient(${towardsCut}, ${NIGHT} 35%, #0A2E1C 100%)`,
                height: half,
                width: sheetWidth,
                transform: [{ translateY: move(SPLIT, END - SPLIT, 0, side === 'top' ? -(half + 40) : half + 40, partEasing) }],
              }]}
            >
              <Animated.View
                style={[StyleSheet.absoluteFill, {
                  backgroundImage: `linear-gradient(${towardsCut}, rgba(27, 127, 58, 0) 30%, rgba(27, 127, 58, 0.55) 100%)`,
                  opacity: dawn,
                }]}
              />
              {/* Gold along the cut, so the parting halves melt into the shop's yellow header */}
              <Animated.View
                style={[StyleSheet.absoluteFill, {
                  backgroundImage: `linear-gradient(${towardsCut}, rgba(168, 216, 74, 0) 62%, rgba(168, 216, 74, 0.55) 86%, ${GOLD} 100%)`,
                  opacity: keys([SPLIT - 80, SPLIT + 120], [0, 1]),
                }]}
              />
            </Animated.View>
          );
        })}
      </View>

      <Animated.View style={[StyleSheet.absoluteFill, { opacity: contentOpacity }]}>
        {/* The rising sun: a soft glow from gold through lime into the green, with slowly turning beams */}
        <View style={styles.centre}>
          <Animated.View
            style={[styles.sun, {
              borderRadius: sunSize / 2,
              height: sunSize,
              opacity: dawn,
              width: sunSize,
              transform: [{ scale: keys([0, IMPACT - 40, IMPACT + 110, IMPACT + 450, SPLIT], [0.5, 0.65, 1.12, 1, 1.06]) }],
            }]}
          />
        </View>
        <View style={styles.centre}>
          <Animated.View
            style={[styles.point, {
              opacity: keys([IMPACT - 20, IMPACT + 300], [0, 1]),
              transform: [{ rotate: keys([IMPACT - 20, END], ['-12deg', '16deg'] as string[]) }, { scale: move(IMPACT - 20, 600, 0.3, 1, easeOut) }],
            }]}
          >
            {BEAMS.map((beam) => (
              <View
                key={`${beam.angle}-${beam.width}`}
                style={[styles.sunbeam, { height: beamLength, left: -beam.width / 2, top: -beamLength, width: beam.width, transform: [{ rotate: `${beam.angle}deg` }] }]}
              />
            ))}
          </Animated.View>
        </View>

        {FIREFLIES.map(({ x, size, start, ms, drift }, index) => (
          <Animated.View
            key={x}
            style={[styles.firefly, {
              backgroundColor: index % 2 === 0 ? GOLD : LIME,
              borderRadius: size / 2,
              boxShadow: `0px 0px 8px 2px ${index % 2 === 0 ? GOLD : LIME}55`,
              height: size,
              left: x * width,
              opacity: keys([start, start + ms * 0.25, start + ms * 0.5, start + ms * 0.7, start + ms], [0, 0.9, 0.4, 0.8, 0]),
              width: size,
              transform: [
                { translateY: keys([start, start + ms], [height * 0.98, height * 0.12]) },
                { translateX: keys([start, start + ms * 0.33, start + ms * 0.66, start + ms], [0, drift, -drift, drift]) },
              ],
            }]}
          />
        ))}

        {slash(SLASH_1, '-38deg', CREAM, LIME)}
        {slash(SLASH_2, '32deg', '#FFFFFF', GOLD)}

        {/* Shockwave and sparks from the last letter's landing */}
        <View style={styles.centre}>
          <Animated.View
            style={[styles.shockwave, {
              opacity: keys([IMPACT - 40, IMPACT, IMPACT + 520], [0, 0.8, 0]),
              transform: [{ scaleX: move(IMPACT - 40, 560, 0.4, 3.4, easeOut) }, { scaleY: move(IMPACT - 40, 560, 0.2, 1.4, easeOut) }],
            }]}
          />
          <View style={styles.point}>
            {SPARKS.map(({ angle, reach, size, color }) => {
              const radians = (angle * Math.PI) / 180;
              return (
                <Animated.View
                  key={angle}
                  style={[styles.spark, {
                    backgroundColor: color,
                    borderRadius: size / 2,
                    height: size,
                    opacity: keys([IMPACT - 30, IMPACT + 20, IMPACT + 420, IMPACT + 800], [0, 1, 0.8, 0]),
                    width: size,
                    transform: [
                      { translateX: move(IMPACT - 30, 830, 0, Math.cos(radians) * reach * width, easeOut) },
                      { translateY: move(IMPACT - 30, 830, 0, Math.sin(radians) * reach * width, easeOut) },
                    ],
                  }]}
                />
              );
            })}
          </View>
        </View>

        {/* The name and tagline shake with the last letter, and rush forward as the screen is cut */}
        <Animated.View
          style={[styles.centre, {
            transform: [
              { translateX: keys([IMPACT - 40, IMPACT, IMPACT + 50, IMPACT + 100, IMPACT + 150, IMPACT + 210], [0, -8, 7, -4, 2, 0]) },
              { translateY: keys([IMPACT - 40, IMPACT, IMPACT + 60, IMPACT + 120, IMPACT + 190], [0, 6, -4, 2, 0]) },
              { scale: keys([IMPACT + 200, SPLIT - 60, SPLIT + 130], [1, 1.03, 1.25]) },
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
                      { translateY: keys([shine, shine + 110, shine + 260], [0, -5, 0]) },
                      { scale: keys([start, start + LETTER_MS * 0.6, start + LETTER_MS * 0.8, start + LETTER_MS], [3.4, 0.9, 1.07, 1]) },
                    ],
                  }]}
                >
                  <Animated.Text allowFontScaling={false} style={[styles.letter, size, { color }]}>{letter}</Animated.Text>
                  {/* A white copy that lights up for a moment, so a shine runs along the name */}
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

          <Animated.View style={[styles.horizon, { width: width * 0.88, transform: [{ scaleX: move(IMPACT, 420, 0, 1, easeOut) }] }]} />

          <Animated.Text
            style={[styles.tagline, {
              maxWidth: width * 0.9,
              opacity: keys([IMPACT + 220, IMPACT + 560], [0, 1]),
              transform: [{ translateY: move(IMPACT + 220, 380, 14, 0, easeOut) }],
            }]}
          >
            {t('Farm & building supplies, delivered')}
          </Animated.Text>
        </Animated.View>

        {/* Soft flash where the slashes meet */}
        <Animated.View style={[StyleSheet.absoluteFill, styles.flash, { opacity: keys([SLASH_2 + 160, SLASH_2 + 230, SLASH_2 + 500], [0, 0.22, 0]) }]} />
      </Animated.View>

      {/* The final cut: a blade of light along the line where the halves part */}
      <View style={[styles.centre, { transform: [{ rotate: CUT_ANGLE }] }]}>
        <Animated.View
          style={[styles.slash, styles.finalCut, {
            opacity: keys([SPLIT - 170, SPLIT - 140, SPLIT + 80, SPLIT + 260], [0, 1, 1, 0]),
            width: sheetWidth,
            transform: [{ translateX: move(SPLIT - 170, 190, sheetWidth, 0, easeOut) }],
          }]}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  // No background of its own: the two halves cover the app until they part
  screen: { ...StyleSheet.absoluteFill, overflow: 'hidden', zIndex: 100 },
  centre: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  // The plain colour is only seen where gradients aren't supported
  half: { backgroundColor: NIGHT, flexShrink: 0 },
  // Overlaps the lower half by 1, so no hairline shows between them
  halfTop: { marginBottom: -1 },
  sun: {
    backgroundImage: 'radial-gradient(circle at center, rgba(255, 214, 10, 0.34) 0%, rgba(168, 216, 74, 0.26) 22%, rgba(60, 165, 75, 0.2) 42%, rgba(27, 127, 58, 0) 70%)',
    flexShrink: 0,
  },
  // A spot without size, for placing things around the middle of the screen
  point: { height: 0, position: 'absolute', width: 0 },
  // Clear at the centre, where all the beams would pile up behind the name
  sunbeam: {
    backgroundImage: 'linear-gradient(to top, rgba(255, 230, 110, 0) 8%, rgba(255, 230, 110, 0.08) 32%, rgba(168, 216, 74, 0.04) 62%, rgba(168, 216, 74, 0) 100%)',
    position: 'absolute',
    transformOrigin: '50% 100%',
  },
  firefly: { position: 'absolute', top: 0 },
  spark: { position: 'absolute' },
  slash: { borderRadius: 3, flexShrink: 0, height: 4 },
  finalCut: { backgroundColor: CREAM, boxShadow: `0px 0px 26px 6px ${GOLD}` },
  shockwave: { borderColor: LIME, borderRadius: 70, borderWidth: 1.5, height: 140, position: 'absolute', width: 140 },
  nameRow: { alignItems: 'center', flexDirection: 'row', justifyContent: 'center' },
  letterBox: { marginHorizontal: -14 },
  // The padding leaves room for the glow, which Android clips at the edge of the text; letterBox takes the space back
  letter: {
    fontFamily: FONT_FAMILY,
    fontWeight: '900',
    paddingHorizontal: 14,
    textShadowColor: 'rgba(3, 40, 20, 0.75)',
    textShadowOffset: { width: 0, height: 3 },
    textShadowRadius: 10,
  },
  letterShine: { color: '#FFFFFF', left: 0, position: 'absolute', textShadowColor: GOLD, textShadowOffset: { width: 0, height: 0 }, textShadowRadius: 14, top: 0 },
  // Fades out at both ends like light on the horizon
  horizon: { backgroundImage: `linear-gradient(to right, transparent, ${LIME} 25%, ${CREAM} 50%, ${GOLD} 75%, transparent)`, height: 2, marginTop: 2 },
  tagline: { color: CREAM, fontFamily: FONT_FAMILY, fontSize: 15, letterSpacing: 0.4, marginTop: 16, textAlign: 'center' },
  flash: { backgroundColor: '#C9E265' },
});
