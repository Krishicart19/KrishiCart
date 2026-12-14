import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

// The Assistant's symbol: a microphone, to show it is for talking to, with sparkles beside it for its cleverness
export function AssistantSymbol({ size, color, sparkle }: { size: number; color: string; sparkle: string }) {
  return (
    <View style={{ height: size, width: size }}>
      <Ionicons name="mic" size={size} color={color} style={{ marginLeft: -size * 0.1 }} />
      <Ionicons name="sparkles" size={size * 0.48} color={sparkle} style={styles.sparkles} />
    </View>
  );
}

const styles = StyleSheet.create({
  sparkles: { position: 'absolute', right: '-12%', top: '-8%' },
});
