import { Ionicons } from '@expo/vector-icons';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from './Typography';

type AddToCartControlProps = {
  quantity: number;
  onAdd: () => void;
  onChangeQuantity: (change: number) => void;
  // 'large' for the product page footer; the default fits product cards
  size?: 'card' | 'large';
};

// How many a long press on − or + changes at once, for buying in bulk
const BULK_STEP = 5;

// White button with a yellow border and green "ADD +". Once in the cart it turns into a single yellow bar with green
// controls: − qty +, changing the quantity by one per tap or five per long press.
export function AddToCartControl({ quantity, onAdd, onChangeQuantity, size = 'card' }: AddToCartControlProps) {
  const large = size === 'large';
  const iconSize = large ? 24 : 18;

  if (quantity === 0) {
    return (
      <Pressable onPress={onAdd} style={({ pressed }) => [styles.box, styles.addButton, large && styles.boxLarge, pressed && styles.pressed]}>
        <Text style={[styles.addText, large && styles.textLarge]}>ADD</Text>
        <Ionicons name="add" size={iconSize} color={GREEN} />
      </Pressable>
    );
  }

  const stepButton = (change: number, icon: ReactNode, label: string) => (
    <Pressable
      onPress={() => onChangeQuantity(change)}
      onLongPress={() => onChangeQuantity(change * BULK_STEP)}
      accessibilityLabel={label}
      hitSlop={4}
      style={({ pressed }) => [styles.stepButton, pressed && styles.pressed]}
    >
      {icon}
    </Pressable>
  );

  return (
    <View style={[styles.box, styles.stepper, large && styles.boxLarge]}>
      {stepButton(-1, <Ionicons name="remove" size={iconSize} color={GREEN} />, 'Remove one')}
      <Text style={[styles.quantity, large && styles.textLarge]}>{quantity}</Text>
      {stepButton(1, <Ionicons name="add" size={iconSize} color={GREEN} />, 'Add one')}
    </View>
  );
}

const GREEN = '#1D7A46';
const YELLOW = '#FFC107';

const styles = StyleSheet.create({
  box: { alignItems: 'center', backgroundColor: '#FFFFFF', borderColor: YELLOW, borderRadius: 7, borderWidth: 1.5, flexDirection: 'row', height: 32, justifyContent: 'center' },
  boxLarge: { borderRadius: 10, height: 48 },
  addButton: { gap: 3, paddingHorizontal: 10 },
  addText: { color: GREEN, fontSize: 13, fontWeight: '700', letterSpacing: 0.5 },
  textLarge: { fontSize: 16 },
  // Filled yellow once the product is in the cart; the three parts share the width, so it fits even narrow cards
  stepper: { backgroundColor: YELLOW, justifyContent: 'space-between', paddingHorizontal: 2 },
  stepButton: { alignItems: 'center', alignSelf: 'stretch', flex: 1, justifyContent: 'center', minWidth: 28 },
  quantity: { color: '#173B2B', fontSize: 14, fontWeight: '700', minWidth: 18, textAlign: 'center' },
  pressed: { opacity: 0.6 },
});
