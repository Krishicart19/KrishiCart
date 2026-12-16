import { useEffect, useRef } from 'react';
import type { ComponentProps } from 'react';
import { Animated, Easing, Image, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { Text } from '../components/Typography';
import type { Order } from '../api';

type IoniconName = ComponentProps<typeof Ionicons>['name'];

const DARK = '#173B2B';
const GREEN = '#1B7F3A';
const YELLOW = '#FFC107';
const MUTED = '#738078';
const BORDER = '#E8EDF2';
const useNativeDriver = Platform.OS !== 'web';

const rupees = (amount: number) => `₹${amount.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

type Props = {
  order: Order;
  onViewOrders: () => void;
  onContinueShopping: () => void;
};

// Shown once an order is placed (cash on delivery) or paid by UPI: an animated tick, then a full receipt of the
// order as saved on the server: number and time, payment, every item with its price, the total, and where it goes.
export function OrderConfirmationScreen({ order, onViewOrders, onContinueShopping }: Props) {
  const tick = useRef(new Animated.Value(0)).current;
  const ring = useRef(new Animated.Value(0)).current;
  const details = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.sequence([
      Animated.parallel([
        Animated.spring(tick, { toValue: 1, friction: 4, tension: 80, useNativeDriver }),
        Animated.timing(ring, { toValue: 1, duration: 900, easing: Easing.out(Easing.quad), useNativeDriver }),
      ]),
      Animated.timing(details, { toValue: 1, duration: 400, easing: Easing.out(Easing.cubic), useNativeDriver }),
    ]).start();
  }, [tick, ring, details]);

  const isCOD = order.paymentMethod === 'COD';
  const total = Number(order.totalAmount);
  // The bill: items, delivery, then whatever came off (coupon, referral bonus, credit), which makes up the total
  const itemsTotal = order.items.reduce((sum, item) => sum + Number(item.price) * item.quantity, 0);
  const deliveryFee = order.deliveryFee ?? null;
  const savings = Math.round((itemsTotal + (deliveryFee ?? 0) - total) * 100) / 100;
  const itemCount = order.items.reduce((sum, item) => sum + item.quantity, 0);
  const placedAt = new Date(order.createdAt).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });

  const payment = isCOD
    ? { label: 'Cash on Delivery', status: `Pay ${rupees(total)} when it arrives`, icon: 'cash-outline' as IoniconName, tone: 'pending' as const }
    : order.paymentStatus === 'verified'
      ? { label: 'UPI', status: 'Payment verified', icon: 'checkmark-circle' as IoniconName, tone: 'done' as const }
      : { label: 'UPI', status: 'Payment received · being verified', icon: 'time-outline' as IoniconName, tone: 'pending' as const };

  return (
    <ScrollView style={styles.page} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      <View style={styles.hero}>
        <View style={styles.tickArea}>
          <Animated.View
            style={[styles.tickRing, {
              opacity: ring.interpolate({ inputRange: [0, 0.2, 1], outputRange: [0, 0.5, 0] }),
              transform: [{ scale: ring.interpolate({ inputRange: [0, 1], outputRange: [0.8, 1.9] }) }],
            }]}
          />
          <Animated.View style={[styles.tickCircle, { transform: [{ scale: tick }] }]}>
            <Ionicons name="checkmark" size={46} color={YELLOW} />
          </Animated.View>
        </View>
        <Text style={styles.heroTitle}>{isCOD ? 'Order placed!' : 'Payment done!'}</Text>
        <Text style={styles.heroText}>
          {isCOD ? 'Your order is confirmed and will be on its way soon.' : "Thanks! We'll verify your payment and confirm your order shortly."}
        </Text>
      </View>

      <Animated.View style={{ opacity: details, transform: [{ translateY: details.interpolate({ inputRange: [0, 1], outputRange: [20, 0] }) }] }}>
        {/* Order number, time and payment */}
        <View style={styles.card}>
          <View style={styles.orderTop}>
            <View>
              <Text style={styles.label}>Order number</Text>
              <Text style={styles.orderNumber}>#{order.id}</Text>
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <Text style={styles.label}>Placed on</Text>
              <Text style={styles.value}>{placedAt}</Text>
            </View>
          </View>
          <View style={styles.divider} />
          <View style={styles.paymentRow}>
            <View style={styles.iconBox}>
              <Ionicons name={payment.icon} size={20} color={GREEN} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.value}>{payment.label}</Text>
              <Text style={[styles.paymentStatus, payment.tone === 'done' && { color: GREEN }]}>{payment.status}</Text>
            </View>
          </View>
          {!isCOD && order.upiTransactionNote ? (
            <View style={styles.noteRow}>
              <Text style={styles.label}>Payment reference</Text>
              <Text style={styles.noteValue}>{order.upiTransactionNote}</Text>
            </View>
          ) : null}
        </View>

        {/* Items */}
        <Text style={styles.sectionTitle}>{itemCount} {itemCount === 1 ? 'item' : 'items'}</Text>
        <View style={styles.card}>
          {order.items.map((item, index) => (
            <View key={item.id ?? `${item.productId}-${index}`} style={[styles.itemRow, index === order.items.length - 1 && { borderBottomWidth: 0, paddingBottom: 0 }]}>
              <View style={styles.itemImage}>
                {item.productImage
                  ? <Image source={{ uri: item.productImage }} style={styles.image} resizeMode="contain" />
                  : <MaterialCommunityIcons name="package-variant" size={24} color="#B5C0BA" />}
              </View>
              <View style={{ flex: 1 }}>
                <Text numberOfLines={2} style={styles.itemName}>{item.productName}</Text>
                <Text style={styles.itemMeta}>
                  {[item.unit, item.selectedVariants].filter(Boolean).join(' · ')}{item.unit || item.selectedVariants ? ' · ' : ''}{rupees(Number(item.price))} × {item.quantity}
                </Text>
              </View>
              <Text style={styles.itemTotal}>{rupees(Number(item.price) * item.quantity)}</Text>
            </View>
          ))}
          <View style={styles.divider} />
          <View style={styles.billRow}>
            <Text style={styles.billLabel}>Item total</Text>
            <Text style={styles.billValue}>{rupees(itemsTotal)}</Text>
          </View>
          {deliveryFee !== null && (
            <View style={styles.billRow}>
              <Text style={styles.billLabel}>
                Delivery{order.vehicleName ? ` (${order.vehicleName}${order.distanceKm != null ? `, ${Number(Number(order.distanceKm).toFixed(1))} km` : ''})` : ''}
              </Text>
              <Text style={styles.billValue}>{deliveryFee > 0 ? rupees(deliveryFee) : 'FREE'}</Text>
            </View>
          )}
          {deliveryFee !== null && savings > 0 && (
            <View style={styles.billRow}>
              <Text style={styles.billLabel}>Discounts & credit</Text>
              <Text style={styles.billValue}>−{rupees(savings)}</Text>
            </View>
          )}
          <View style={styles.billRow}>
            <Text style={styles.billStrong}>{isCOD ? 'To pay on delivery' : 'Amount paid'}</Text>
            <Text style={styles.billStrong}>{rupees(total)}</Text>
          </View>
        </View>

        {/* Delivery */}
        <Text style={styles.sectionTitle}>Delivering to</Text>
        <View style={[styles.card, styles.addressCard]}>
          <View style={styles.iconBox}>
            <Ionicons name="location-outline" size={20} color={GREEN} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.value}>{order.userName}</Text>
            <Text style={styles.addressText}>+91 {order.userMobile}</Text>
            <Text style={styles.addressText}>{order.deliveryAddress}</Text>
            <Text style={styles.addressText}>PIN {order.pinCode}</Text>
          </View>
        </View>

        <Pressable onPress={onViewOrders} style={({ pressed }) => [styles.primaryButton, pressed && { opacity: 0.85 }]}>
          <Ionicons name="receipt-outline" size={18} color={DARK} />
          <Text style={styles.primaryText}>Track in My Orders</Text>
        </Pressable>
        <Pressable onPress={onContinueShopping} style={({ pressed }) => [styles.secondaryButton, pressed && { opacity: 0.7 }]}>
          <Text style={styles.secondaryText}>Continue shopping</Text>
        </Pressable>
      </Animated.View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { backgroundColor: '#F6F8FA', flex: 1 },
  content: { padding: 12, paddingBottom: 32 },

  hero: { alignItems: 'center', backgroundColor: DARK, borderRadius: 22, marginBottom: 16, paddingHorizontal: 20, paddingVertical: 24 },
  tickArea: { alignItems: 'center', height: 96, justifyContent: 'center', width: 96 },
  tickRing: { borderColor: YELLOW, borderRadius: 48, borderWidth: 3, height: 84, position: 'absolute', width: 84 },
  tickCircle: { alignItems: 'center', backgroundColor: GREEN, borderColor: YELLOW, borderRadius: 42, borderWidth: 3, height: 84, justifyContent: 'center', width: 84 },
  heroTitle: { color: '#FFFFFF', fontSize: 24, fontWeight: '700', marginTop: 10 },
  heroText: { color: 'rgba(255, 255, 255, 0.85)', fontSize: 14, lineHeight: 20, marginTop: 6, textAlign: 'center' },

  card: { backgroundColor: '#FFFFFF', borderColor: BORDER, borderRadius: 16, borderWidth: 1, marginBottom: 14, padding: 14 },
  sectionTitle: { color: MUTED, fontSize: 12, fontWeight: '700', letterSpacing: 0.5, marginBottom: 8, paddingHorizontal: 4, textTransform: 'uppercase' },
  label: { color: MUTED, fontSize: 12 },
  value: { color: DARK, fontSize: 14, fontWeight: '600', marginTop: 2 },
  orderTop: { alignItems: 'flex-start', flexDirection: 'row', justifyContent: 'space-between' },
  orderNumber: { color: DARK, fontSize: 22, fontWeight: '700', marginTop: 2 },
  divider: { borderColor: '#E3E8E5', borderStyle: 'dashed', borderTopWidth: 1, marginVertical: 12 },

  paymentRow: { alignItems: 'center', flexDirection: 'row', gap: 12 },
  iconBox: { alignItems: 'center', backgroundColor: '#EAF5EC', borderRadius: 10, height: 38, justifyContent: 'center', width: 38 },
  paymentStatus: { color: '#9A6B00', fontSize: 12, marginTop: 2 },
  noteRow: { alignItems: 'center', backgroundColor: '#FFF8E1', borderRadius: 10, flexDirection: 'row', justifyContent: 'space-between', marginTop: 12, paddingHorizontal: 12, paddingVertical: 8 },
  noteValue: { color: DARK, fontSize: 14, fontWeight: '700', letterSpacing: 0.5 },

  itemRow: { alignItems: 'center', borderBottomColor: '#F0F2F4', borderBottomWidth: 1, flexDirection: 'row', gap: 12, paddingBottom: 12, marginBottom: 12 },
  itemImage: { alignItems: 'center', backgroundColor: '#F0F6FC', borderRadius: 10, height: 50, justifyContent: 'center', overflow: 'hidden', width: 50 },
  image: { height: '88%', width: '88%' },
  itemName: { color: DARK, fontSize: 14, fontWeight: '600' },
  itemMeta: { color: MUTED, fontSize: 12, marginTop: 2 },
  itemTotal: { color: DARK, fontSize: 14, fontWeight: '700' },

  billRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 3 },
  billLabel: { color: MUTED, fontSize: 14 },
  billValue: { color: DARK, fontSize: 14, fontWeight: '600' },
  billStrong: { color: DARK, fontSize: 16, fontWeight: '700' },

  addressCard: { flexDirection: 'row', gap: 12 },
  addressText: { color: MUTED, fontSize: 13, lineHeight: 19 },

  primaryButton: { alignItems: 'center', backgroundColor: YELLOW, borderRadius: 14, flexDirection: 'row', gap: 8, justifyContent: 'center', marginTop: 6, paddingVertical: 15 },
  primaryText: { color: DARK, fontSize: 15, fontWeight: '700' },
  secondaryButton: { alignItems: 'center', borderColor: DARK, borderRadius: 14, borderWidth: 1, marginTop: 10, paddingVertical: 14 },
  secondaryText: { color: DARK, fontSize: 15, fontWeight: '700' },
});
