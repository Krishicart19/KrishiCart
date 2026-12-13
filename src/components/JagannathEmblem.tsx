import { StyleSheet, View } from 'react-native';

// Lord Jagannath's simple "o!o" symbol: two big round rings for eyes with a red tilak, drawn like a "!", between them
export function JagannathEmblem({ eyeColor = '#000000', size = 17 }: { eyeColor?: string; size?: number }) {
  const eye = { borderColor: eyeColor, borderRadius: size / 2, borderWidth: size * 0.2, height: size, width: size };
  // The "!" stands taller than the eyes
  const line = size * 0.3;
  return (
    <View style={[styles.mark, { gap: size * 0.23 }]}>
      <View style={eye} />
      <View style={[styles.tilak, { height: size * 1.5 }]}>
        <View style={[styles.red, { borderRadius: line / 2, height: size * 1.05, width: line }]} />
        <View style={[styles.red, { borderRadius: line / 2, height: line, width: line }]} />
      </View>
      <View style={eye} />
    </View>
  );
}

const styles = StyleSheet.create({
  mark: { alignItems: 'center', flexDirection: 'row' },
  tilak: { alignItems: 'center', justifyContent: 'space-between' },
  red: { backgroundColor: '#D32F2F' },
});
