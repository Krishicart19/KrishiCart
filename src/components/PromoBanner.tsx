import { Image, StyleSheet, View } from 'react-native';
import { Text } from './Typography';

import { PromoBannerConfig } from '../config/promotions';

// Advertisement banner: shows the configured image, or a designed offer banner when no image is set
export function PromoBanner({ banner }: { banner: PromoBannerConfig }) {
  if (banner.imageUrl) {
    return (
      <View style={styles.container}>
        <Image source={{ uri: banner.imageUrl }} style={styles.image} resizeMode="cover" />
      </View>
    );
  }

  return (
    <View style={[styles.container, styles.designed, { backgroundColor: banner.backgroundColor }]}>
      {/* Decorative circles for depth */}
      <View style={[styles.circle, styles.circleLarge, { backgroundColor: banner.accentColor }]} />
      <View style={[styles.circle, styles.circleSmall, { backgroundColor: banner.accentColor }]} />
      <View style={[styles.badge, { backgroundColor: banner.accentColor }]}>
        <Text style={styles.badgeText}>{banner.badge}</Text>
      </View>
      <Text style={styles.title}>{banner.title}</Text>
      <Text style={styles.subtitle}>{banner.subtitle}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { aspectRatio: 2.4, borderRadius: 16, overflow: 'hidden', width: '100%' },
  image: { height: '100%', width: '100%' },
  designed: { justifyContent: 'center', paddingHorizontal: 20 },
  circle: { borderRadius: 999, position: 'absolute' },
  circleLarge: { height: 160, opacity: 0.25, right: -40, top: -50, width: 160 },
  circleSmall: { bottom: -30, height: 90, opacity: 0.18, right: 70, width: 90 },
  badge: { alignSelf: 'flex-start', borderRadius: 6, marginBottom: 8, paddingHorizontal: 8, paddingVertical: 3 },
  badgeText: { color: '#173B2B', fontSize: 11, fontWeight: '800', letterSpacing: 1 },
  title: { color: '#FFFFFF', fontSize: 26, fontWeight: '800' },
  subtitle: { color: '#EEF3F0', fontSize: 13, marginTop: 4 },
});
