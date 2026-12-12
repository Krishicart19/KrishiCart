import React from 'react';
import { Platform, Text as RNText, TextInput as RNTextInput } from 'react-native';

// The app's typeface: each platform's own sans-serif (San Francisco on iOS, Roboto on Android)
export const FONT_FAMILY = Platform.select({
  web: 'system-ui, -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif',
  ios: 'System',
  default: 'sans-serif',
});

// Drop-in replacements for React Native's Text and TextInput that apply FONT_FAMILY; a style can still override it
export function Text({ style, ...props }: React.ComponentProps<typeof RNText>) {
  return <RNText {...props} style={[{ fontFamily: FONT_FAMILY }, style]} />;
}

export function TextInput({ style, ...props }: React.ComponentProps<typeof RNTextInput>) {
  return <RNTextInput {...props} style={[{ fontFamily: FONT_FAMILY }, style]} />;
}
