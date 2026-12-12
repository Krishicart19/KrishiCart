import { Pressable, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

// Plain "<" used at the top left of every page. The 40px box is only the tap area; nothing is drawn behind the sign
export function BackButton({ onPress, label = 'Back' }: { onPress: () => void; label?: string }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={({ pressed }) => [styles.button, pressed && styles.pressed]}>
      <Ionicons name="chevron-back" size={28} color="#1F2933" style={styles.icon} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { alignItems: 'flex-start', height: 40, justifyContent: 'center', width: 40 },
  pressed: { opacity: 0.5 },
  // Keeps the "<" a little in from the edge of the screen
  icon: { marginLeft: 2 },
});
