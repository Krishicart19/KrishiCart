import { useRef } from 'react';
import { Animated, Easing, Image, Pressable, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import type { HostInstance } from 'react-native';
import { Text } from './Typography';

import { Product } from '../types/catalog';
import { AddToCartControl } from './AddToCartControl';
import { sellingPrice } from '../utils/pricing';
import { isLowStock } from '../utils/stock';
import { useFlyToCart } from '../context/FlyToCartContext';
import { PRODUCT_DULL, PRODUCT_MAIN } from '../config/productText';

type ProductCardProps = {
  product: Product;
  quantity: number;
  onAdd: (product: Product) => void;
  onChangeQuantity: (productId: string, change: number) => void;
  onOpen: (product: Product) => void;
  compact?: boolean;
  // Stretches the image out to the card's edges, for the biggest picture in narrow grid cards
  fullBleedImage?: boolean;
  style?: StyleProp<ViewStyle>;
};

// The "% OFF" badge is a small blue cloth hanging over the picture's top edge, with a wavy hem. Its bright version fades
// in over the dark one and back out, over and over.
// One animation is shared by every badge, so they all change together and it costs the same for any number of cards.
const CLOTH_DARK = require('../../assets/discount-cloth-dark.png');
const CLOTH_BRIGHT = require('../../assets/discount-cloth-bright.png');
const BADGE_FADE_MS = 600;
const badgeFade = new Animated.Value(0);
Animated.loop(
  Animated.sequence([
    Animated.timing(badgeFade, { toValue: 1, duration: BADGE_FADE_MS, easing: Easing.inOut(Easing.ease), useNativeDriver: false }),
    Animated.timing(badgeFade, { toValue: 0, duration: BADGE_FADE_MS, easing: Easing.inOut(Easing.ease), useNativeDriver: false }),
  ]),
).start();

export function ProductCard({ product, quantity, onAdd, onChangeQuantity, onOpen, compact = false, fullBleedImage = false, style }: ProductCardProps) {
  const hasDiscount = Boolean(product.discount && product.discount > 0);
  const discountedPrice = sellingPrice(product);
  const lowStock = isLowStock(product);
  const flyToCart = useFlyToCart();
  const imageRef = useRef<HostInstance>(null);

  // The first add sends the picture flying into the cart bar
  const add = () => {
    onAdd(product);
    flyToCart?.flyToCart(imageRef.current, product.imageUrl);
  };

  return (
    <Pressable onPress={() => onOpen(product)} style={[styles.card, compact && styles.compactCard, style]}>
      <View ref={imageRef} collapsable={false} style={[styles.imageContainer, fullBleedImage && styles.fullBleedImageContainer]}>
        {product.imageUrl ? (
          <Image source={{ uri: product.imageUrl }} style={styles.productImage} resizeMode="contain" />
        ) : (
          <View style={styles.noImage}>
            <Text style={styles.noImageText}>No Image</Text>
          </View>
        )}
        {hasDiscount && (
          <View style={[styles.discountBadge, compact && styles.compactDiscountBadge]}>
            <Image source={CLOTH_DARK} style={styles.discountCloth} resizeMode="stretch" />
            <Animated.Image source={CLOTH_BRIGHT} style={[styles.discountCloth, { opacity: badgeFade }]} resizeMode="stretch" />
            <Text style={[styles.discountText, compact && styles.compactDiscountText]}>{product.discount}%</Text>
            <Text style={[styles.discountOffText, compact && styles.compactDiscountOffText]}>OFF</Text>
          </View>
        )}
      </View>
      <Text numberOfLines={2} style={[styles.name, compact && styles.compactName]}>{product.name}</Text>
      <Text style={styles.unit}>{product.unit}</Text>
      <View style={styles.ratingRow}>
        <Text style={styles.rating}>★ {product.rating}{product.reviewCount ? <Text style={styles.reviewCount}> ({product.reviewCount})</Text> : null}</Text>
        {lowStock && <Text style={styles.lowStock}>Only {product.stock} left</Text>}
      </View>
      <View style={styles.priceRow}>
        <Text style={[styles.price, compact && styles.compactPrice]}>₹{discountedPrice}</Text>
        {hasDiscount && <Text style={styles.originalPrice}>₹{product.price}</Text>}
        {/* Compact cards are too narrow for it */}
        {hasDiscount && !compact && <Text style={styles.savings}>Save ₹{product.price - discountedPrice}</Text>}
      </View>
      {/* Full card width, so the « − qty + » bar has room once the product is in the cart */}
      <View style={styles.footer}>
        <AddToCartControl
          quantity={quantity}
          onAdd={add}
          onChangeQuantity={(change) => onChangeQuantity(product.id, change)}
        />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#FFFFFF',
    borderColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    padding: 6,
    width: 170,
    marginBottom: 12,
  },
  imageContainer: {
    aspectRatio: 1,
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 4,
    position: 'relative',
    overflow: 'hidden',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E8EDF2',
  },
  // Cancels the card's padding on three sides, so the image spans the card's full width
  fullBleedImageContainer: {
    borderTopLeftRadius: 11,
    borderTopRightRadius: 11,
    marginBottom: 6,
    marginHorizontal: -6,
    marginTop: -6,
  },
  productImage: {
    width: '100%',
    height: '100%',
  },
  noImage: {
    width: '100%',
    height: '100%',
    backgroundColor: '#FFFFFF',
    justifyContent: 'center',
    alignItems: 'center',
  },
  noImageText: {
    color: '#999',
    fontSize: 12,
  },
  discountBadge: {
    alignItems: 'center',
    height: 44,
    justifyContent: 'center',
    left: 5,
    // Keeps the text clear of the hem and the shadow at the bottom of the cloth picture
    paddingBottom: 9,
    position: 'absolute',
    top: 0,
    width: 40,
  },
  discountCloth: { height: '100%', left: 0, position: 'absolute', top: 0, width: '100%' },
  discountText: { color: '#FFFFFF', fontSize: 13, fontWeight: '800', lineHeight: 15 },
  discountOffText: { color: '#FFFFFF', fontSize: 10, fontWeight: '700', letterSpacing: 0.5, lineHeight: 12 },
  name: { color: PRODUCT_MAIN, fontSize: 13, fontWeight: '700', height: 34, lineHeight: 17 },
  unit: { color: PRODUCT_DULL, fontSize: 12, lineHeight: 16, marginTop: 1 },
  ratingRow: { alignItems: 'center', flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 2 },
  lowStock: { color: '#C62828', fontSize: 12, fontWeight: '700' },
  reviewCount: { color: PRODUCT_DULL },
  rating: { color: '#A86500', fontSize: 12, fontWeight: '400' },
  priceRow: { alignItems: 'baseline', flexDirection: 'row', flexWrap: 'wrap', gap: 4, marginTop: 3 },
  // Cards beside each other stretch to one height; this keeps their buttons level when one has an extra line
  footer: { marginTop: 'auto', paddingTop: 6 },
  price: { color: PRODUCT_MAIN, fontSize: 15, fontWeight: '700' },
  originalPrice: { color: PRODUCT_DULL, fontSize: 12, textDecorationLine: 'line-through' },
  savings: { color: PRODUCT_DULL, fontSize: 12, fontWeight: '600' },
  // Compact variant: sized to match the 4-per-row category tiles
  compactCard: { borderRadius: 14, margin: 3, marginBottom: 6, padding: 3, width: '23%' },
  compactDiscountBadge: { height: 33, left: 2, paddingBottom: 7, width: 30 },
  compactDiscountText: { fontSize: 10, lineHeight: 11 },
  compactDiscountOffText: { fontSize: 8, letterSpacing: 0, lineHeight: 9 },
  compactName: { fontSize: 12, height: 32, lineHeight: 16 },
  compactPrice: { fontSize: 14 },
});
