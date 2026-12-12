import React from 'react';
import { Platform, Text as RNText, TextInput as RNTextInput } from 'react-native';
import { useLanguage } from '../i18n/LanguageContext';

// The app's typeface: each platform's own sans-serif (San Francisco on iOS, Roboto on Android)
export const FONT_FAMILY = Platform.select({
  web: 'system-ui, -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif',
  ios: 'System',
  default: 'sans-serif',
});

// The pieces of a text in reading order, with fragments opened up
function flatten(children: React.ReactNode): React.ReactNode[] {
  return React.Children.toArray(children).flatMap((child) =>
    React.isValidElement<{ children?: React.ReactNode }>(child) && child.type === React.Fragment ? flatten(child.props.children) : [child]);
}

// Translates a whole sentence at once, because word order differs between languages. Nested pieces, such as a bold
// price, become {0}, {1}... in the sentence and go back wherever the translation puts them (each translates itself)
function translateChildren(children: React.ReactNode, t: (text: string) => string): React.ReactNode {
  if (typeof children === 'string') return t(children);
  const nested: React.ReactNode[] = [];
  const sentence = flatten(children)
    .map((piece) => (typeof piece === 'string' || typeof piece === 'number' ? String(piece) : `{${nested.push(piece) - 1}}`))
    .join('');
  const translated = t(sentence);
  if (nested.length === 0) return translated;
  return translated.split(/(\{\d+\})/).map((part, index) => {
    const slot = part.match(/^\{(\d+)\}$/);
    return slot ? <React.Fragment key={`piece-${index}`}>{nested[Number(slot[1])]}</React.Fragment> : part;
  });
}

// Drop-in replacements for React Native's Text and TextInput that apply FONT_FAMILY (a style can still override it) and
// show the chosen language. Screens write plain English; see src/i18n/kn.ts for the Kannada
export function Text({ style, children, ...props }: React.ComponentProps<typeof RNText>) {
  const { language, t } = useLanguage();
  return <RNText {...props} style={[{ fontFamily: FONT_FAMILY }, style]}>{language === 'en' ? children : translateChildren(children, t)}</RNText>;
}

export function TextInput({ style, placeholder, ...props }: React.ComponentProps<typeof RNTextInput>) {
  const { t } = useLanguage();
  return <RNTextInput {...props} placeholder={placeholder ? t(placeholder) : placeholder} style={[{ fontFamily: FONT_FAMILY }, style]} />;
}
