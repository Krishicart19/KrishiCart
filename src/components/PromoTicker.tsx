import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Platform, StyleSheet, View } from 'react-native';
import { Text } from './Typography';
import { useLanguage } from '../i18n/LanguageContext';

type PromoTickerProps = {
  messages: string[];
};

const SPEED_PX_PER_SECOND = 40;

// Running note: the messages scroll right-to-left in a continuous loop
export function PromoTicker({ messages }: PromoTickerProps) {
  const translateX = useRef(new Animated.Value(0)).current;
  const [containerWidth, setContainerWidth] = useState(0);
  const [textWidth, setTextWidth] = useState(0);
  const { t } = useLanguage();
  const text = messages.map(t).join('     •     ');

  useEffect(() => {
    if (!containerWidth || !textWidth) return;
    // Start just off the right edge and run until the text has fully left on the left
    translateX.setValue(containerWidth);
    const distance = containerWidth + textWidth;
    const loop = Animated.loop(
      Animated.timing(translateX, {
        toValue: -textWidth,
        duration: (distance / SPEED_PX_PER_SECOND) * 1000,
        easing: Easing.linear,
        useNativeDriver: Platform.OS !== 'web',
      }),
    );
    loop.start();
    return () => loop.stop();
  }, [containerWidth, textWidth, translateX]);

  if (messages.length === 0) return null;

  return (
    <View style={styles.container} onLayout={(event) => setContainerWidth(event.nativeEvent.layout.width)}>
      <Animated.View style={[styles.track, { transform: [{ translateX }] }]}>
        <Text numberOfLines={1} style={styles.text} onLayout={(event) => setTextWidth(event.nativeEvent.layout.width)}>
          {text}
        </Text>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { backgroundColor: '#FFF8E1', borderRadius: 8, height: 30, justifyContent: 'center', marginTop: 2, overflow: 'hidden' },
  // Wide track so the single-line text is never wrapped or clipped by the container width
  track: { flexDirection: 'row', left: 0, position: 'absolute', width: 10000 },
  text: { color: '#173B2B', fontSize: 13, fontWeight: '600' },
});
