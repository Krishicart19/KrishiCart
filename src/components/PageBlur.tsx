import type { ComponentRef, RefObject } from 'react';
import { Platform, StyleSheet, View, ViewStyle } from 'react-native';
import { BlurView } from 'expo-blur';

// Browsers blur by themselves. Only a little, so the page can still be followed
const WEB_BLUR = { backdropFilter: 'blur(1.8px)' } as unknown as ViewStyle;

// Softens the page behind the Assistant. The page stays usable: touches go through. Android needs to be told which view to
// blur; versions before 12 are too slow at it and get a light veil instead
export function PageBlur({ page }: { page: RefObject<ComponentRef<typeof View> | null> }) {
  if (Platform.OS === 'web') return <View pointerEvents="none" style={[StyleSheet.absoluteFill, WEB_BLUR]} />;
  return <BlurView pointerEvents="none" blurTarget={page} blurMethod="dimezisBlurViewSdk31Plus" intensity={9} style={StyleSheet.absoluteFill} />;
}
