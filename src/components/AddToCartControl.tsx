import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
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

const BULK_STEP = 5;

// White button with a yellow border and green "ADD +". Once in the cart it turns into a single yellow bar with green
// controls: « − qty + », where − and + change the quantity by one and « and » remove or add five at a time.
export function AddToCartControl({ quantity, onAdd, onChangeQuantity, size = 'card' }: AddToCartControlProps) {
  const large = size === 'large';
  const iconSize = large ? 20 : 13;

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
      accessibilityLabel={label}
      hitSlop={4}
      style={({ pressed }) => [styles.stepButton, pressed && styles.pressed]}
    >
      {icon}
    </Pressable>
  );

  return (
    <View style={[styles.box, styles.stepper, large && styles.boxLarge]}>
      {stepButton(-BULK_STEP, <MaterialCommunityIcons name="chevron-double-left" size={iconSize + 2} color={GREEN} />, `Remove ${BULK_STEP}`)}
      {stepButton(-1, <Ionicons name="remove" size={iconSize} color={GREEN} />, 'Remove one')}
      <Text style={[styles.quantity, large && styles.textLarge]}>{quantity}</Text>
      {stepButton(1, <Ionicons name="add" size={iconSize} color={GREEN} />, 'Add one')}
      {stepButton(BULK_STEP, <MaterialCommunityIcons name="chevron-double-right" size={iconSize + 2} color={GREEN} />, `Add ${BULK_STEP}`)}
    </View>
  );
}

const GREEN = '#1D7A46';
const YELLOW = '#FFC107';

const styles = StyleSheet.create({
  box: { alignItems: 'center', backgroundColor: '#FFFFFF', borderColor: YELLOW, borderRadius: 7, borderWidth: 1.5, flexDirection: 'row', height: 26, justifyContent: 'center' },
  boxLarge: { borderRadius: 10, height: 44 },
  addButton: { gap: 3, paddingHorizontal: 10 },
  addText: { color: GREEN, fontSize: 11, fontWeight: '700', letterSpacing: 0.5 },
  textLarge: { fontSize: 16 },
  // Filled yellow once the product is in the cart; the five parts share the width, so it fits even narrow cards
  stepper: { backgroundColor: YELLOW, justifyContent: 'space-between', paddingHorizontal: 2 },
  stepButton: { alignItems: 'center', alignSelf: 'stretch', flex: 1, justifyContent: 'center', minWidth: 0 },
  quantity: { color: GREEN, fontSize: 12, fontWeight: '700', minWidth: 14, textAlign: 'center' },
  pressed: { opacity: 0.6 },
});
