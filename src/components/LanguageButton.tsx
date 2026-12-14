import { Pressable, StyleSheet } from 'react-native';
import { Text } from './Typography';
import { useLanguage } from '../i18n/LanguageContext';

// Switches between English and Kannada; names the other language, in its own script, so anyone can find it
export function LanguageButton() {
  const { language, setLanguage } = useLanguage();
  const next = language === 'en' ? 'kn' : 'en';
  return (
    <Pressable
      onPress={() => setLanguage(next)}
      hitSlop={10}
      accessibilityRole="button"
      accessibilityLabel={next === 'kn' ? 'Change language to Kannada' : 'Change language to English'}
      style={({ pressed }) => [styles.button, pressed && { opacity: 0.6 }]}
    >
      <Text style={styles.text}>{next === 'kn' ? 'ಕನ್ನಡ' : 'Eng'}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  // The logo box's soft yellow, so it blends into the yellow header
  button: { alignItems: 'center', backgroundColor: '#FFE066', borderRadius: 9, height: 26, justifyContent: 'center', marginLeft: 'auto', width: 42 },
  text: { color: '#173B2B', fontSize: 11.5, fontWeight: '700', lineHeight: 16 },
});
