import React from 'react';
import { Platform, Text as RNText, TextInput as RNTextInput } from 'react-native';

// The app's typeface. Android ships no Times New Roman, so it falls back to the system serif there.
export const FONT_FAMILY = Platform.select({
  web: '"Times New Roman", Times, serif',
  ios: 'Times New Roman',
  default: 'serif',
});

// Drop-in replacements for React Native's Text and TextInput that apply FONT_FAMILY; a style can still override it
export function Text({ style, ...props }: React.ComponentProps<typeof RNText>) {
  return <RNText {...props} style={[{ fontFamily: FONT_FAMILY }, style]} />;
}

export function TextInput({ style, ...props }: React.ComponentProps<typeof RNTextInput>) {
  return <RNTextInput {...props} style={[{ fontFamily: FONT_FAMILY }, style]} />;
}
