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
  button: { alignItems: 'center', backgroundColor: '#FFFFFF', borderRadius: 10, height: 30, justifyContent: 'center', marginLeft: 'auto', width: 48 },
  text: { color: '#173B2B', fontSize: 13, fontWeight: '700', lineHeight: 18 },
});
