import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Image, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { FONT_FAMILY, Text } from '../components/Typography';
import { PRODUCT_DULL } from '../config/productText';
import { AddToCartControl } from '../components/AddToCartControl';
import { sellingPrice } from '../utils/pricing';
import { CartItem } from '../types/catalog';
import { DELIVERY_FEE, FREE_DELIVERY_THRESHOLD, STANDARD_VEHICLE_ID, estimateLoad, vehicleDeliveryFee, vehicleFits } from '../config/delivery';
import { api, VehicleType } from '../api';
import { vehicleIcon } from '../components/vehicleIcon';
import { DeliveryPromiseLine } from '../components/DeliveryPromise';
import { BackButton } from '../components/BackButton';
import { FIRST_ORDER_COUPON, firstOrderDiscountFor } from '../config/coupons';
import { useCoupon } from '../context/CouponContext';
import { creditUsableFor, referralBonusFor } from '../config/referrals';

const DARK_GREEN = '#173B2B';
const GREEN = '#1D7A46';
const GOLD = '#FFC107';
const MUTED = '#738078';
const useNativeDriver = Platform.OS !== 'web';

const rupees = (amount: number) => `₹${amount.toLocaleString('en-IN')}`;

type CartScreenProps = {
  cart: CartItem[];
  total: number;
  onChangeQuantity: (id: string, change: number) => void;
  onBack: () => void;
  onCheckout: () => void;
};

// The cart: a free-delivery progress card with the delivery promise, the first-order coupon, then items slide in one after another as cards with price, discount and a quantity control,
// followed by a bill summary (MRP, discount, coupon, delivery, to pay), and a footer with the amount and a shining checkout button.
export function CartScreen({ cart, total, onChangeQuantity, onBack, onCheckout }: CartScreenProps) {
  const enter = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(enter, { toValue: 1, duration: 320, easing: Easing.out(Easing.cubic), useNativeDriver }).start();
  }, [enter]);

  const screenStyle = {
    opacity: enter,
    transform: [{ translateY: enter.interpolate({ inputRange: [0, 1], outputRange: [24, 0] }) }],
  };

  const itemCount = cart.reduce((sum, item) => sum + item.quantity, 0);
  const mrpTotal = cart.reduce((sum, item) => sum + item.quantity * Number(item.price), 0);
  const savings = mrpTotal - total;
  // Heavy or large orders need a bigger vehicle than the two-wheeler; the cart shows the one checkout will suggest
  // (the smallest that fits), which the customer can change there
  const [vehicles, setVehicles] = useState<VehicleType[]>([]);
  useEffect(() => {
    api.getVehicleTypes().then(setVehicles).catch(() => setVehicles([]));
  }, []);
  const load = useMemo(() => estimateLoad(cart.map((item) => ({ name: item.name, unit: item.unit, quantity: item.quantity }))), [cart]);
  const vehicle = vehicles.find((item) => vehicleFits(item, load)) ?? vehicles[vehicles.length - 1] ?? null;
  const needsVehicle = vehicle !== null && vehicle.id !== STANDARD_VEHICLE_ID;
  // `total` is the items at selling price; the delivery fee (if any) comes on top, as the server charges it
  const deliveryFee = total > 0 ? vehicleDeliveryFee(vehicle, total) : 0;
  const coupon = useCoupon();
  const couponDiscount = coupon.applied && coupon.eligible !== false ? firstOrderDiscountFor(total) : 0;
  // Both come off automatically, in the same order the server applies them
  const referralBonus = referralBonusFor(total, couponDiscount, coupon.referralBonus);
  const creditUsed = creditUsableFor(coupon.creditBalance, total + deliveryFee - couponDiscount - referralBonus);
  const toPay = total + deliveryFee - couponDiscount - referralBonus - creditUsed;
  const totalSavings = savings + couponDiscount + referralBonus + creditUsed;

  return (
    <Animated.View style={[styles.page, screenStyle]}>
      <View style={styles.header}>
        <BackButton onPress={onBack} />
        <View style={styles.headerText}>
          <Text style={styles.title}>Your cart</Text>
          {cart.length > 0 && <Text style={styles.subtitle}>{itemCount} {itemCount === 1 ? 'item' : 'items'}</Text>}
        </View>
      </View>

      {cart.length === 0 ? (
        <EmptyCart onBrowse={onBack} />
      ) : (
        <>
          <ScrollView contentContainerStyle={styles.list} showsVerticalScrollIndicator={false}>
            {needsVehicle ? <VehicleNotice vehicle={vehicle!} fee={deliveryFee} /> : <FreeDeliveryProgress itemsTotal={total} />}

            {coupon.eligible !== false && (
              <CouponCard itemsTotal={total} applied={coupon.applied} onApply={() => coupon.setApplied(true)} onRemove={() => coupon.setApplied(false)} />
            )}

            {totalSavings > 0 && (
              <View style={styles.savingsBanner}>
                <MaterialCommunityIcons name="tag-heart" size={20} color={GREEN} />
                <Text style={styles.savingsText}>You're saving <Text style={styles.savingsAmount}>{rupees(totalSavings)}</Text> on this order</Text>
              </View>
            )}

            {cart.map((item, index) => (
              <CartRow key={item.id} item={item} index={index} onChangeQuantity={onChangeQuantity} />
            ))}

            <View style={styles.billCard}>
              <Text style={styles.billTitle}>Bill details</Text>
              <BillLine label="Item total (MRP)" value={rupees(mrpTotal)} />
              {savings > 0 && <BillLine label="Product discount" value={`− ${rupees(savings)}`} highlight />}
              {couponDiscount > 0 && <BillLine label={`Coupon (${FIRST_ORDER_COUPON.code})`} value={`− ${rupees(couponDiscount)}`} highlight />}
              {referralBonus > 0 && <BillLine label="Referral bonus 🎁" value={`− ${rupees(referralBonus)}`} highlight />}
              {creditUsed > 0 && <BillLine label="Krishi credit" value={`− ${rupees(creditUsed)}`} highlight />}
              {deliveryFee > 0
                ? <BillLine label={needsVehicle ? `Delivery (${vehicle!.name})` : 'Delivery'} value={rupees(deliveryFee)} />
                : <BillLine label="Delivery" value="FREE" struck={rupees(DELIVERY_FEE)} highlight />}
              <View style={styles.billDivider} />
              <BillLine label="To pay" value={rupees(toPay)} strong />
            </View>
          </ScrollView>

          <CheckoutFooter total={toPay} savings={totalSavings} onCheckout={onCheckout} />
        </>
      )}
    </Animated.View>
  );
}

// An item card that slides in after the ones above it, with a remove button that sweeps it away
function CartRow({ item, index, onChangeQuantity }: { item: CartItem; index: number; onChangeQuantity: (id: string, change: number) => void }) {
  const appear = useRef(new Animated.Value(0)).current;
  const unitPrice = sellingPrice(item);
  const discount = item.discount ?? 0;

  useEffect(() => {
    Animated.timing(appear, { toValue: 1, duration: 380, delay: 80 + index * 70, easing: Easing.out(Easing.back(1.4)), useNativeDriver }).start();
    // Only on first appearance: later quantity changes shouldn't replay it
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [appear]);

  const remove = () => {
    Animated.timing(appear, { toValue: 0, duration: 220, easing: Easing.in(Easing.quad), useNativeDriver }).start(() => {
      onChangeQuantity(item.id, -item.quantity);
    });
  };

  return (
    <Animated.View
      style={[styles.itemCard, {
        opacity: appear,
        transform: [{ translateX: appear.interpolate({ inputRange: [0, 1], outputRange: [48, 0] }) }],
      }]}
    >
      <View style={styles.itemImage}>
        {item.imageUrl ? (
          <Image source={{ uri: item.imageUrl }} style={styles.image} resizeMode="contain" />
        ) : (
          <MaterialCommunityIcons name="package-variant" size={30} color="#B5C0BA" />
        )}
        {discount > 0 && (
          <View style={styles.discountBadge}>
            <Text style={styles.discountText}>{discount}% OFF</Text>
          </View>
        )}
      </View>

      <View style={styles.itemInfo}>
        <View style={styles.itemTopRow}>
          <Text numberOfLines={2} style={styles.itemName}>{item.name}</Text>
          <Pressable onPress={remove} hitSlop={8} style={({ pressed }) => [styles.removeButton, pressed && { opacity: 0.6 }]} accessibilityLabel={`Remove ${item.name}`}>
            <Ionicons name="trash-outline" size={16} color="#B3261E" />
          </Pressable>
        </View>
        {item.unit ? <Text style={styles.itemUnit}>{item.unit}</Text> : null}

        <View style={styles.itemBottomRow}>
          <View>
            <View style={styles.priceRow}>
              <Text style={styles.itemPrice}>{rupees(unitPrice)}</Text>
              {discount > 0 && <Text style={styles.itemMrp}>{rupees(Number(item.price))}</Text>}
            </View>
            {item.quantity > 1 && <Text style={styles.lineTotal}>{rupees(unitPrice * item.quantity)} for {item.quantity}</Text>}
          </View>
          <AddToCartControl
            quantity={item.quantity}
            onAdd={() => onChangeQuantity(item.id, 1)}
            onChangeQuantity={(change) => onChangeQuantity(item.id, change)}
          />
        </View>
      </View>
    </Animated.View>
  );
}

// `struck` shows a crossed-out amount before the value, e.g. the delivery fee that was waived
function BillLine({ label, value, highlight, strong, struck }: { label: string; value: string; highlight?: boolean; strong?: boolean; struck?: string }) {
  return (
    <View style={styles.billLine}>
      <Text style={[styles.billLabel, strong && styles.billStrong]}>{label}</Text>
      <Text style={[styles.billValue, highlight && { color: GREEN }, strong && styles.billStrong]}>
        {struck ? <Text style={styles.billStruck}>{struck} </Text> : null}{value}
      </Text>
    </View>
  );
}

// A ticket-style card for the first-order coupon. Applying it makes the card pop and turn green. Below the coupon's
// minimum it says how much more to add; if already applied it switches on by itself once the cart gets there
function CouponCard({ itemsTotal, applied, onApply, onRemove }: { itemsTotal: number; applied: boolean; onApply: () => void; onRemove: () => void }) {
  const pop = useRef(new Animated.Value(1)).current;
  const short = Math.max(0, FIRST_ORDER_COUPON.minItemsTotal - itemsTotal);
  const active = applied && short === 0;

  const apply = () => {
    onApply();
    pop.setValue(0.94);
    Animated.spring(pop, { toValue: 1, friction: 3.5, tension: 160, useNativeDriver }).start();
  };

  return (
    <Animated.View style={[styles.couponCard, active && styles.couponCardApplied, { transform: [{ scale: pop }] }]}>
      <View style={[styles.couponIcon, active && styles.couponIconApplied]}>
        <MaterialCommunityIcons name={active ? 'check-decagram' : 'ticket-percent-outline'} size={22} color={active ? '#FFFFFF' : DARK_GREEN} />
      </View>
      <View style={styles.couponInfo}>
        <Text style={styles.couponCode}>{FIRST_ORDER_COUPON.code}{active ? ' applied 🎉' : ''}</Text>
        <Text style={styles.couponText}>
          {active
            ? <>You save <Text style={styles.couponStrong}>{rupees(FIRST_ORDER_COUPON.discount)}</Text> on your first order</>
            : short > 0
              ? <>Add <Text style={styles.couponStrong}>{rupees(short)}</Text> more to get {rupees(FIRST_ORDER_COUPON.discount)} off{applied ? ' (applies automatically)' : ''}</>
              : <><Text style={styles.couponStrong}>{rupees(FIRST_ORDER_COUPON.discount)} off</Text> your first order</>}
        </Text>
      </View>
      {applied ? (
        <Pressable onPress={onRemove} hitSlop={8} accessibilityLabel={`Remove coupon ${FIRST_ORDER_COUPON.code}`}>
          <Text style={styles.couponRemove}>Remove</Text>
        </Pressable>
      ) : (
        <Pressable
          onPress={apply}
          disabled={short > 0}
          accessibilityLabel={`Apply coupon ${FIRST_ORDER_COUPON.code}`}
          style={({ pressed }) => [styles.couponApply, short > 0 && styles.couponApplyDisabled, pressed && { opacity: 0.8 }]}
        >
          <Text style={[styles.couponApplyText, short > 0 && styles.couponApplyTextDisabled]}>Apply</Text>
        </Pressable>
      )}
    </Animated.View>
  );
}

// "Add ₹X more for FREE delivery" with a bar that fills towards the threshold; once reached, the bar turns green,
// the truck gives a little hop and the message celebrates. Below it, when the order will arrive
function FreeDeliveryProgress({ itemsTotal }: { itemsTotal: number }) {
  const progress = Math.min(1, itemsTotal / FREE_DELIVERY_THRESHOLD);
  const unlocked = progress >= 1;
  const remaining = Math.max(0, FREE_DELIVERY_THRESHOLD - itemsTotal);
  const fill = useRef(new Animated.Value(0)).current;
  const hop = useRef(new Animated.Value(0)).current;
  const wasUnlocked = useRef(unlocked);

  useEffect(() => {
    // Width cannot use the native driver
    Animated.timing(fill, { toValue: progress, duration: 500, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
  }, [progress, fill]);

  useEffect(() => {
    if (unlocked && !wasUnlocked.current) {
      hop.setValue(0);
      Animated.sequence([
        Animated.timing(hop, { toValue: 1, duration: 160, easing: Easing.out(Easing.quad), useNativeDriver }),
        Animated.spring(hop, { toValue: 0, friction: 3, tension: 120, useNativeDriver }),
      ]).start();
    }
    wasUnlocked.current = unlocked;
  }, [unlocked, hop]);

  return (
    <View style={[styles.deliveryCard, unlocked && styles.deliveryCardUnlocked]}>
      <View style={styles.deliveryTop}>
        <Animated.View style={[styles.deliveryIcon, unlocked && styles.deliveryIconUnlocked, { transform: [{ translateY: hop.interpolate({ inputRange: [0, 1], outputRange: [0, -6] }) }] }]}>
          <MaterialCommunityIcons name={unlocked ? 'truck-check' : 'truck-outline'} size={20} color={unlocked ? '#FFFFFF' : DARK_GREEN} />
        </Animated.View>
        <Text style={styles.deliveryMessage}>
          {unlocked
            ? <>Yay! You've unlocked <Text style={styles.deliveryStrong}>FREE delivery</Text></>
            : <>Add <Text style={styles.deliveryStrong}>{rupees(remaining)}</Text> more for <Text style={styles.deliveryStrong}>FREE delivery</Text></>}
        </Text>
      </View>
      <View style={styles.progressTrack}>
        <Animated.View style={[styles.progressFill, unlocked && styles.progressFillUnlocked, { width: fill.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }) }]} />
      </View>
      {!unlocked && <Text style={styles.deliveryHint}>{rupees(DELIVERY_FEE)} delivery on orders below {rupees(FREE_DELIVERY_THRESHOLD)}</Text>}
      <View style={styles.deliveryDivider} />
      <DeliveryPromiseLine />
    </View>
  );
}

// In place of the free-delivery bar when the order is too heavy or large for a two-wheeler
function VehicleNotice({ vehicle, fee }: { vehicle: VehicleType; fee: number }) {
  return (
    <View style={styles.deliveryCard}>
      <View style={styles.deliveryTop}>
        <View style={styles.deliveryIcon}>
          <MaterialCommunityIcons name={vehicleIcon(vehicle.id)} size={20} color={DARK_GREEN} />
        </View>
        <Text style={styles.deliveryMessage}>
          A big order! It comes by <Text style={styles.deliveryStrong}>{vehicle.name}</Text> for <Text style={styles.deliveryStrong}>{rupees(fee)}</Text>
        </Text>
      </View>
      <Text style={styles.deliveryHint}>You can choose another vehicle at checkout.</Text>
      <View style={styles.deliveryDivider} />
      <DeliveryPromiseLine />
    </View>
  );
}

// Amount to pay (it bumps whenever it changes) and a checkout button with a light sweeping across it every few seconds
function CheckoutFooter({ total, savings, onCheckout }: { total: number; savings: number; onCheckout: () => void }) {
  const bump = useRef(new Animated.Value(1)).current;
  const shine = useRef(new Animated.Value(0)).current;
  const press = useRef(new Animated.Value(0)).current;
  const firstRender = useRef(true);

  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    bump.setValue(1.15);
    Animated.spring(bump, { toValue: 1, friction: 4, tension: 160, useNativeDriver }).start();
  }, [total, bump]);

  useEffect(() => {
    const loop = Animated.loop(Animated.sequence([
      Animated.delay(1600),
      Animated.timing(shine, { toValue: 1, duration: 900, easing: Easing.inOut(Easing.quad), useNativeDriver }),
      Animated.timing(shine, { toValue: 0, duration: 0, useNativeDriver }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [shine]);

  const pressTo = (value: number) => Animated.spring(press, { toValue: value, friction: 6, tension: 200, useNativeDriver }).start();

  return (
    <View style={styles.footer}>
      <View style={styles.footerAmount}>
        <Animated.Text style={[styles.footerTotal, { transform: [{ scale: bump }] }]}>{rupees(total)}</Animated.Text>
        <Text style={styles.footerNote}>{savings > 0 ? `Saved ${rupees(savings)}` : 'Total to pay'}</Text>
      </View>

      <Animated.View style={{ flex: 1, transform: [{ scale: press.interpolate({ inputRange: [0, 1], outputRange: [1, 0.96] }) }] }}>
        <Pressable onPress={onCheckout} onPressIn={() => pressTo(1)} onPressOut={() => pressTo(0)} style={styles.checkoutButton}>
          <Animated.View
            pointerEvents="none"
            style={[styles.shine, { transform: [{ translateX: shine.interpolate({ inputRange: [0, 1], outputRange: [-80, 260] }) }, { rotate: '20deg' }] }]}
          />
          <Text style={styles.checkoutText}>Checkout</Text>
          <Ionicons name="arrow-forward" size={18} color={GOLD} />
        </Pressable>
      </Animated.View>
    </View>
  );
}

// A cart that floats gently above its shadow, with a button back to the shop
function EmptyCart({ onBrowse }: { onBrowse: () => void }) {
  const float = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(float, { toValue: 1, duration: 1300, easing: Easing.inOut(Easing.sin), useNativeDriver }),
      Animated.timing(float, { toValue: 0, duration: 1300, easing: Easing.inOut(Easing.sin), useNativeDriver }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [float]);

  return (
    <View style={styles.empty}>
      <Animated.View style={[styles.emptyBadge, { transform: [{ translateY: float.interpolate({ inputRange: [0, 1], outputRange: [0, -10] }) }] }]}>
        <MaterialCommunityIcons name="cart-outline" size={56} color={DARK_GREEN} />
      </Animated.View>
      <Animated.View style={[styles.emptyShadow, { transform: [{ scaleX: float.interpolate({ inputRange: [0, 1], outputRange: [1, 0.75] }) }], opacity: float.interpolate({ inputRange: [0, 1], outputRange: [0.18, 0.08] }) }]} />
      <Text style={styles.emptyTitle}>Your cart is empty</Text>
      <Text style={styles.emptyText}>Looks like you haven't added anything yet. Browse building and home supplies to get started.</Text>
      <Pressable onPress={onBrowse} style={({ pressed }) => [styles.browseButton, pressed && { opacity: 0.85 }]}>
        <Text style={styles.browseText}>Start shopping</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { backgroundColor: '#F6F8F7', flex: 1 },
  header: { alignItems: 'center', backgroundColor: '#FFFFFF', boxShadow: '0px 2px 10px rgba(23, 59, 43, 0.06)', flexDirection: 'row', gap: 12, paddingHorizontal: 12, paddingVertical: 12 },
  headerText: { flex: 1 },
  title: { color: DARK_GREEN, fontSize: 21, fontWeight: '700', lineHeight: 26 },
  subtitle: { color: MUTED, fontSize: 13 },
  list: { padding: 12, paddingBottom: 24 },

  // Free-delivery card: gold while filling, green once unlocked
  deliveryCard: { backgroundColor: '#FFFFFF', borderColor: '#FFE58A', borderRadius: 16, borderWidth: 1, boxShadow: '0px 4px 14px rgba(23, 59, 43, 0.06)', marginBottom: 12, padding: 14 },
  deliveryCardUnlocked: { borderColor: '#BFE3CB' },
  deliveryTop: { alignItems: 'center', flexDirection: 'row', gap: 10 },
  deliveryIcon: { alignItems: 'center', backgroundColor: '#FFF4CC', borderRadius: 18, height: 36, justifyContent: 'center', width: 36 },
  deliveryIconUnlocked: { backgroundColor: GREEN },
  deliveryMessage: { color: DARK_GREEN, flex: 1, fontSize: 14, lineHeight: 20 },
  deliveryStrong: { color: GREEN, fontWeight: '700' },
  progressTrack: { backgroundColor: '#F0F2F1', borderRadius: 4, height: 8, marginTop: 12, overflow: 'hidden' },
  progressFill: { backgroundColor: GOLD, borderRadius: 4, height: '100%' },
  progressFillUnlocked: { backgroundColor: GREEN },
  deliveryHint: { color: MUTED, fontSize: 12, marginTop: 6 },
  deliveryDivider: { borderColor: '#E3E8E5', borderStyle: 'dashed', borderTopWidth: 1, marginVertical: 10 },

  // Coupon ticket: dashed gold edge, turning green once applied
  couponCard: { alignItems: 'center', backgroundColor: '#FFFDF3', borderColor: '#F2C94C', borderRadius: 16, borderStyle: 'dashed', borderWidth: 1.5, flexDirection: 'row', gap: 12, marginBottom: 12, paddingHorizontal: 14, paddingVertical: 12 },
  couponCardApplied: { backgroundColor: '#EEF7F1', borderColor: '#7CC495' },
  couponIcon: { alignItems: 'center', backgroundColor: '#FFE58A', borderRadius: 12, height: 40, justifyContent: 'center', width: 40 },
  couponIconApplied: { backgroundColor: GREEN },
  couponInfo: { flex: 1 },
  couponCode: { color: DARK_GREEN, fontSize: 14, fontWeight: '700', letterSpacing: 0.6 },
  couponText: { color: MUTED, fontSize: 12, lineHeight: 17, marginTop: 2 },
  couponStrong: { color: GREEN, fontWeight: '700' },
  couponApply: { backgroundColor: DARK_GREEN, borderRadius: 10, paddingHorizontal: 14, paddingVertical: 8 },
  couponApplyDisabled: { backgroundColor: '#E3E8E5' },
  couponApplyText: { color: GOLD, fontSize: 13, fontWeight: '700' },
  couponApplyTextDisabled: { color: '#9AA5A0' },
  couponRemove: { color: '#B3261E', fontSize: 13, fontWeight: '700' },

  savingsBanner: { alignItems: 'center', backgroundColor: '#E8F5EC', borderColor: '#BFE3CB', borderRadius: 14, borderStyle: 'dashed', borderWidth: 1, flexDirection: 'row', gap: 8, marginBottom: 12, paddingHorizontal: 14, paddingVertical: 10 },
  savingsText: { color: DARK_GREEN, flex: 1, fontSize: 14, fontWeight: '600' },
  savingsAmount: { color: GREEN, fontWeight: '700' },

  itemCard: { backgroundColor: '#FFFFFF', borderRadius: 18, boxShadow: '0px 4px 14px rgba(23, 59, 43, 0.08)', elevation: 3, flexDirection: 'row', gap: 12, marginBottom: 12, padding: 12 },
  itemImage: { alignItems: 'center', backgroundColor: '#F0F6FC', borderRadius: 14, height: 84, justifyContent: 'center', overflow: 'hidden', width: 84 },
  image: { height: '88%', width: '88%' },
  discountBadge: { backgroundColor: GREEN, borderBottomRightRadius: 10, left: 0, paddingHorizontal: 6, paddingVertical: 2, position: 'absolute', top: 0 },
  discountText: { color: '#FFFFFF', fontSize: 10, fontWeight: '700', letterSpacing: 0.3 },
  itemInfo: { flex: 1, justifyContent: 'space-between' },
  itemTopRow: { alignItems: 'flex-start', flexDirection: 'row', gap: 8 },
  itemName: { color: DARK_GREEN, flex: 1, fontSize: 15, fontWeight: '700', lineHeight: 20 },
  removeButton: { alignItems: 'center', backgroundColor: '#FDECEA', borderRadius: 14, height: 28, justifyContent: 'center', width: 28 },
  itemUnit: { color: PRODUCT_DULL, fontSize: 12, marginTop: 2 },
  itemBottomRow: { alignItems: 'flex-end', flexDirection: 'row', justifyContent: 'space-between', marginTop: 8 },
  priceRow: { alignItems: 'baseline', flexDirection: 'row', gap: 6 },
  itemPrice: { color: DARK_GREEN, fontSize: 17, fontWeight: '700' },
  itemMrp: { color: PRODUCT_DULL, fontSize: 12, textDecorationLine: 'line-through' },
  lineTotal: { color: MUTED, fontSize: 12, marginTop: 2 },

  billCard: { backgroundColor: '#FFFFFF', borderRadius: 18, boxShadow: '0px 4px 14px rgba(23, 59, 43, 0.08)', elevation: 3, marginTop: 4, padding: 16 },
  billTitle: { color: DARK_GREEN, fontSize: 16, fontWeight: '700', marginBottom: 10 },
  billLine: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4 },
  billLabel: { color: MUTED, fontSize: 14 },
  billValue: { color: DARK_GREEN, fontSize: 14, fontWeight: '600' },
  billStrong: { color: DARK_GREEN, fontSize: 16, fontWeight: '700' },
  billStruck: { color: '#9AA5A0', fontWeight: '400', textDecorationLine: 'line-through' },
  billDivider: { borderColor: '#E3E8E5', borderStyle: 'dashed', borderTopWidth: 1, marginVertical: 8 },

  footer: { alignItems: 'center', backgroundColor: '#FFFFFF', borderTopLeftRadius: 22, borderTopRightRadius: 22, boxShadow: '0px -4px 16px rgba(23, 59, 43, 0.10)', elevation: 12, flexDirection: 'row', gap: 14, paddingHorizontal: 16, paddingBottom: 16, paddingTop: 14 },
  footerAmount: { minWidth: 96 },
  footerTotal: { color: DARK_GREEN, fontFamily: FONT_FAMILY, fontSize: 22, fontWeight: '700', transformOrigin: 'left' },
  footerNote: { color: GREEN, fontSize: 12, marginTop: 1 },
  checkoutButton: { alignItems: 'center', backgroundColor: DARK_GREEN, borderRadius: 14, boxShadow: '0px 6px 14px rgba(23, 59, 43, 0.30)', flexDirection: 'row', gap: 8, justifyContent: 'center', overflow: 'hidden', paddingVertical: 15 },
  checkoutText: { color: '#FFFFFF', fontSize: 16, fontWeight: '700', letterSpacing: 0.3 },
  shine: { backgroundColor: 'rgba(255, 255, 255, 0.18)', height: 90, left: 0, position: 'absolute', top: -20, width: 36 },

  empty: { alignItems: 'center', flex: 1, justifyContent: 'center', paddingHorizontal: 32 },
  emptyBadge: { alignItems: 'center', backgroundColor: '#FFF4CC', borderRadius: 60, height: 120, justifyContent: 'center', width: 120 },
  emptyShadow: { backgroundColor: DARK_GREEN, borderRadius: 50, height: 10, marginTop: 14, width: 80 },
  emptyTitle: { color: DARK_GREEN, fontSize: 20, fontWeight: '700', marginTop: 20 },
  emptyText: { color: MUTED, fontSize: 14, lineHeight: 20, marginTop: 6, textAlign: 'center' },
  browseButton: { backgroundColor: GOLD, borderRadius: 14, marginTop: 22, paddingHorizontal: 28, paddingVertical: 13 },
  browseText: { color: DARK_GREEN, fontSize: 15, fontWeight: '700' },
});
