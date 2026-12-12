import { ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Text } from './Typography';

import { CartItem, Product } from '../types/catalog';
import { ProductCard } from './ProductCard';

type ProductRailProps = {
  title: string;
  subtitle?: string;
  // Shown on the right of the title, e.g. a countdown
  accessory?: ReactNode;
  products: Product[];
  cart: CartItem[];
  onAdd: (product: Product) => void;
  onChangeQuantity: (productId: string, change: number) => void;
  onOpen: (product: Product) => void;
};

// A titled, horizontally scrolling row of product cards
export function ProductRail({ title, subtitle, accessory, products, cart, onAdd, onChangeQuantity, onOpen }: ProductRailProps) {
  if (products.length === 0) return null;

  return (
    <View style={styles.section}>
      <View style={styles.header}>
        <View style={styles.headerText}>
          <Text style={styles.title}>{title}</Text>
          {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
        </View>
        {accessory}
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
        {products.map((product) => (
          <ProductCard
            key={product.id}
            product={product}
            quantity={cart.find((item) => item.id === product.id)?.quantity ?? 0}
            onAdd={onAdd}
            onChangeQuantity={onChangeQuantity}
            onOpen={onOpen}
            style={styles.card}
          />
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { marginBottom: 18 },
  header: { alignItems: 'center', flexDirection: 'row', marginBottom: 10 },
  headerText: { flex: 1 },
  title: { color: '#1D2B27', fontSize: 19, fontWeight: '700' },
  subtitle: { color: '#738078', fontSize: 12, marginTop: 2 },
  // Side padding lets the first and last cards' shadows show instead of being clipped
  row: { gap: 10, paddingHorizontal: 2, paddingVertical: 4 },
  card: { marginBottom: 0, width: 150 },
});
