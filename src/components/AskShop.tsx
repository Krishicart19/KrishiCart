import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Text } from './Typography';
import { callShop, chatWithShop, hasShopPhone } from '../config/support';

// "Need help? Ask us" on the product page, with WhatsApp and Call buttons. Hidden until the shop's number is set
export function AskShop({ productName }: { productName: string }) {
  if (!hasShopPhone) return null;

  return (
    <View style={styles.card}>
      <Text style={styles.title}>Need help? Ask us</Text>
      <View style={styles.buttons}>
        <Pressable onPress={() => chatWithShop(productName)} accessibilityRole="button" style={({ pressed }) => [styles.button, styles.whatsapp, pressed && styles.pressed]}>
          <Ionicons name="logo-whatsapp" size={20} color="#FFFFFF" />
          <Text style={styles.whatsappText}>WhatsApp</Text>
        </Pressable>
        <Pressable onPress={callShop} accessibilityRole="button" style={({ pressed }) => [styles.button, styles.call, pressed && styles.pressed]}>
          <Ionicons name="call-outline" size={19} color="#173B2B" />
          <Text style={styles.callText}>Call</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: '#F6F8FA', borderRadius: 12, gap: 10, marginTop: 18, padding: 12 },
  title: { color: '#173B2B', fontSize: 15, fontWeight: '700', lineHeight: 20 },
  buttons: { flexDirection: 'row', gap: 10 },
  button: { alignItems: 'center', borderRadius: 10, flex: 1, flexDirection: 'row', gap: 8, height: 44, justifyContent: 'center' },
  whatsapp: { backgroundColor: '#1B8F4A' },
  whatsappText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
  call: { backgroundColor: '#FFFFFF', borderColor: '#FFC107', borderWidth: 1.5 },
  callText: { color: '#173B2B', fontSize: 15, fontWeight: '700' },
  pressed: { opacity: 0.7 },
});
