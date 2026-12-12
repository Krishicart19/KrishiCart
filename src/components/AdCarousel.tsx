import { useCallback, useEffect, useRef, useState } from 'react';
import { NativeScrollEvent, NativeSyntheticEvent, ScrollView, StyleSheet, View } from 'react-native';
import type { ScrollViewInstance } from 'react-native';

import { PromoBannerConfig } from '../config/promotions';
import { PromoBanner } from './PromoBanner';

const AUTO_ADVANCE_MS = 4000;

// Sliding advertisements: one banner per page, auto-advancing in a loop, swipeable, with page dots
export function AdCarousel({ slides }: { slides: PromoBannerConfig[] }) {
  const scrollRef = useRef<ScrollViewInstance>(null);
  const [width, setWidth] = useState(0);
  const [index, setIndex] = useState(0);
  const indexRef = useRef(0);
  indexRef.current = index;
  // Bumped when the user swipes, so the auto-advance timer restarts instead of jumping right after a swipe
  const [interaction, setInteraction] = useState(0);

  useEffect(() => {
    if (!width || slides.length < 2) return;
    const timer = setInterval(() => {
      const next = (indexRef.current + 1) % slides.length;
      scrollRef.current?.scrollTo({ x: next * width, animated: true });
      setIndex(next);
    }, AUTO_ADVANCE_MS);
    return () => clearInterval(timer);
  }, [width, slides.length, interaction]);

  const handleScrollEnd = useCallback((event: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (!width) return;
    setIndex(Math.round(event.nativeEvent.contentOffset.x / width));
  }, [width]);

  if (slides.length === 0) return null;

  return (
    <View style={styles.container} onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
      <ScrollView
        ref={scrollRef}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onScrollBeginDrag={() => setInteraction((n) => n + 1)}
        onMomentumScrollEnd={handleScrollEnd}
        // Web has no momentum events; settle the dot from the final scroll position instead
        onScroll={handleScrollEnd}
        scrollEventThrottle={100}
      >
        {slides.map((slide, slideIndex) => (
          <View key={slideIndex} style={{ width }}>
            <PromoBanner banner={slide} />
          </View>
        ))}
      </ScrollView>

      {slides.length > 1 && (
        <View style={styles.dots}>
          {slides.map((_, dotIndex) => (
            <View key={dotIndex} style={[styles.dot, dotIndex === index && styles.dotActive]} />
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { marginBottom: 18 },
  dots: { flexDirection: 'row', gap: 6, justifyContent: 'center', marginTop: 8 },
  dot: { backgroundColor: '#D3D9DF', borderRadius: 3, height: 6, width: 6 },
  // The current page's dot stretches into a short pill
  dotActive: { backgroundColor: '#173B2B', width: 18 },
});
