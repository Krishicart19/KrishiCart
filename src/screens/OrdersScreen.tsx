import { useCallback, useEffect, useMemo, useState } from 'react';
import type { ComponentProps } from 'react';
import { ActivityIndicator, Image, Linking, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../components/Typography';
import * as Clipboard from 'expo-clipboard';
import { BackButton } from '../components/BackButton';
import { PullToRefresh } from '../components/PullToRefresh';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { vehicleIcon } from '../components/vehicleIcon';

import { api, Order } from '../api';
import { useAuth } from '../context/AuthContext';
import { Product } from '../types/catalog';

type IoniconName = ComponentProps<typeof Ionicons>['name'];
type OrderStatus = Order['orderStatus'];
type Filter = 'all' | 'active' | 'delivered' | 'cancelled';

// No green on this page: charcoal for texts and blue for what is done or can be tapped
const DARK = '#1F2430';
const BLUE = '#2459D6';
const PALE_BLUE = '#E7EEFF';
const MUTED = '#737985';
const BORDER = '#ECEEF0';
const PAGE = '#F5F6F7';
// Two light yellows: for the summary and buttons, and for small surfaces
const YELLOW = '#FFEC99';
const PALE_YELLOW = '#FFF6D1';

// Yellow while the order is on its way, blue once it is there, red when cancelled
const ON_ITS_WAY = { background: PALE_YELLOW, color: DARK };
const STATUS: Record<OrderStatus, { label: string; icon: IoniconName; background: string; color: string }> = {
  placed: { label: 'Placed', icon: 'receipt-outline', ...ON_ITS_WAY },
  confirmed: { label: 'Confirmed', icon: 'checkmark-circle-outline', ...ON_ITS_WAY },
  processing: { label: 'Packing', icon: 'cube-outline', ...ON_ITS_WAY },
  shipped: { label: 'On the way', icon: 'bicycle-outline', ...ON_ITS_WAY },
  delivered: { label: 'Delivered', icon: 'checkmark-done', background: PALE_BLUE, color: BLUE },
  cancelled: { label: 'Cancelled', icon: 'close', background: '#FBE9E7', color: '#B3261E' },
};

// The delivery journey shown on the tracker, in order
const STEPS: { status: OrderStatus; label: string }[] = [
  { status: 'placed', label: 'Placed' },
  { status: 'confirmed', label: 'Confirmed' },
  { status: 'processing', label: 'Packed' },
  { status: 'shipped', label: 'Shipped' },
  { status: 'delivered', label: 'Delivered' },
];

const ACTIVE_STATUSES: OrderStatus[] = ['placed', 'confirmed', 'processing', 'shipped'];

const FILTERS: { key: Filter; label: string; matches: (order: Order) => boolean }[] = [
  { key: 'all', label: 'All', matches: () => true },
  { key: 'active', label: 'Active', matches: (order) => ACTIVE_STATUSES.includes(order.orderStatus) },
  { key: 'delivered', label: 'Delivered', matches: (order) => order.orderStatus === 'delivered' },
  { key: 'cancelled', label: 'Cancelled', matches: (order) => order.orderStatus === 'cancelled' },
];

function paymentBadge(order: Order): { label: string; background: string; color: string } {
  if (order.paymentStatus === 'verified') return { label: 'Paid', background: PALE_BLUE, color: BLUE };
  if (order.paymentStatus === 'failed') return { label: 'Payment failed', background: '#FBE9E7', color: '#B3261E' };
  if (order.paymentMethod === 'COD') return { label: 'Pay on delivery', background: '#F0F2F3', color: '#4A5560' };
  if (order.paymentStatus === 'submitted') return { label: 'Verifying payment', background: PALE_YELLOW, color: DARK };
  return { label: 'Payment pending', background: PALE_YELLOW, color: DARK };
}

const rupees = (amount: number | string) => `₹${Number(amount).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

const formatDateTime = (dateString: string) => {
  const date = new Date(dateString);
  const day = date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  const time = date.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
  return `${day}, ${time}`;
};

type OrdersScreenProps = {
  onBack: () => void;
  // Puts the order's items back in the cart; returns how many of them could be added (some may no longer be sold)
  onReorder: (order: Order) => number;
  // The product of an old order, for its picture; undefined when it is no longer sold and can't be reordered
  productById: (productId: string) => Product | undefined;
};

// The user's orders: a summary, filter chips, and a card per order with a delivery tracker.
// Pulling the page down loads them again. Tapping a card opens its details: every item, the delivery address, the bill and actions.
export function OrdersScreen({ onBack, onReorder, productById }: OrdersScreenProps) {
  const { user, token } = useAuth();
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(false);
  const [filter, setFilter] = useState<Filter>('all');
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [copiedId, setCopiedId] = useState<number | null>(null);

  const loadOrders = useCallback(async () => {
    if (!user || !token) return;
    try {
      const result = await api.getUserOrders(token, user.id);
      // Newest first
      setOrders([...result].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()));
      setError(false);
    } catch (loadError) {
      console.error('Failed to load orders:', loadError);
      setError(true);
    }
  }, [user, token]);

  useEffect(() => {
    loadOrders().finally(() => setLoading(false));
  }, [loadOrders]);

  const refresh = useCallback(() => {
    setRefreshing(true);
    loadOrders().finally(() => setRefreshing(false));
  }, [loadOrders]);

  const summary = useMemo(() => {
    const placed = orders.filter((order) => order.orderStatus !== 'cancelled');
    return {
      count: orders.length,
      spent: placed.reduce((total, order) => total + Number(order.totalAmount), 0),
      active: orders.filter((order) => ACTIVE_STATUSES.includes(order.orderStatus)).length,
    };
  }, [orders]);

  const activeFilter = FILTERS.find((item) => item.key === filter) ?? FILTERS[0];
  const visibleOrders = orders.filter(activeFilter.matches);

  const copyOrderId = async (orderId: number) => {
    await Clipboard.setStringAsync(`KC${orderId}`);
    setCopiedId(orderId);
    setTimeout(() => setCopiedId((current) => (current === orderId ? null : current)), 1500);
  };

  return (
    <PullToRefresh color={BLUE} refreshing={refreshing} onRefresh={refresh} style={styles.page} contentContainerStyle={styles.content}>
      <View style={styles.header}>
        <BackButton onPress={onBack} />
        <Text style={styles.title}>Your orders</Text>
        {/* As wide as the back button, so the title stays in the middle */}
        <View style={{ width: 40 }} />
      </View>

      {loading ? (
        <ActivityIndicator size="large" color={BLUE} style={{ marginTop: 60 }} />
      ) : error && orders.length === 0 ? (
        <View style={styles.emptyState}>
          <Ionicons name="cloud-offline-outline" size={48} color={MUTED} />
          <Text style={styles.emptyTitle}>Couldn't load your orders</Text>
          <Text style={styles.emptyText}>Check your connection and try again.</Text>
          <Pressable onPress={refresh} style={styles.primaryButton}>
            <Text style={styles.primaryButtonText}>Try again</Text>
          </Pressable>
        </View>
      ) : orders.length === 0 ? (
        <View style={styles.emptyState}>
          <Ionicons name="bag-handle-outline" size={52} color={MUTED} />
          <Text style={styles.emptyTitle}>No orders yet</Text>
          <Text style={styles.emptyText}>When you place an order, you can track it here.</Text>
          <Pressable onPress={onBack} style={styles.primaryButton}>
            <Text style={styles.primaryButtonText}>Start shopping</Text>
          </Pressable>
        </View>
      ) : (
        <>
          {/* At a glance: how many orders, how much spent, how many still on their way */}
          <View style={styles.summary}>
            <SummaryFigure value={String(summary.count)} label={summary.count === 1 ? 'Order' : 'Orders'} />
            <View style={styles.summaryDivider} />
            <SummaryFigure value={rupees(summary.spent)} label="Total spent" />
            <View style={styles.summaryDivider} />
            <SummaryFigure value={String(summary.active)} label="In progress" />
          </View>

          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
            {FILTERS.map((item) => {
              const selected = item.key === filter;
              const count = orders.filter(item.matches).length;
              return (
                <Pressable key={item.key} onPress={() => setFilter(item.key)} style={[styles.filterChip, selected && styles.filterChipSelected]}>
                  <Text style={[styles.filterText, selected && styles.filterTextSelected]}>{item.label}</Text>
                  <View style={[styles.filterCount, selected && styles.filterCountSelected]}>
                    <Text style={[styles.filterCountText, selected && styles.filterCountTextSelected]}>{count}</Text>
                  </View>
                </Pressable>
              );
            })}
          </ScrollView>

          {visibleOrders.length === 0 ? (
            <Text style={styles.noMatch}>No {activeFilter.label.toLowerCase()} orders.</Text>
          ) : (
            visibleOrders.map((order) => (
              <OrderCard
                key={order.id}
                order={order}
                expanded={expandedId === order.id}
                copied={copiedId === order.id}
                onToggle={() => setExpandedId((current) => (current === order.id ? null : order.id))}
                onCopyId={() => copyOrderId(order.id)}
                onReorder={() => onReorder(order)}
                productById={productById}
              />
            ))
          )}
        </>
      )}
    </PullToRefresh>
  );
}

function SummaryFigure({ value, label }: { value: string; label: string }) {
  return (
    <View style={styles.summaryFigure}>
      <Text numberOfLines={1} adjustsFontSizeToFit style={styles.summaryValue}>{value}</Text>
      <Text style={styles.summaryLabel}>{label}</Text>
    </View>
  );
}

type OrderCardProps = {
  order: Order;
  expanded: boolean;
  copied: boolean;
  productById: (productId: string) => Product | undefined;
  onToggle: () => void;
  onCopyId: () => void;
  onReorder: () => void;
};

function OrderCard({ order, expanded, copied, productById, onToggle, onCopyId, onReorder }: OrderCardProps) {
  const status = STATUS[order.orderStatus] ?? STATUS.placed;
  const payment = paymentBadge(order);
  const items = order.items ?? [];
  const itemCount = items.reduce((total, item) => total + item.quantity, 0);
  const subtotal = items.reduce((total, item) => total + item.quantity * Number(item.price), 0);
  const couponDiscount = Number(order.couponDiscount ?? 0);
  const referralBonus = Number(order.referralBonus ?? 0);
  const creditUsed = Number(order.creditUsed ?? 0);
  // The order stores only its grand total (items + delivery − coupon − referral bonus − credit), so delivery is what remains
  const delivery = Math.max(0, Number(order.totalAmount) - subtotal + couponDiscount + referralBonus + creditUsed);
  const named = items.slice(0, 2);
  const canReorder = items.some((item) => productById(item.productId));
  const onItsWay = ACTIVE_STATUSES.includes(order.orderStatus);

  return (
    <View style={styles.card}>
      <Pressable onPress={onToggle} style={({ pressed }) => pressed && { opacity: 0.7 }}>
        {/* What is happening with the order comes first */}
        <View style={styles.cardTop}>
          <View style={[styles.statusIcon, { backgroundColor: status.background }]}>
            <Ionicons name={status.icon} size={22} color={status.color} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.statusText, { color: status.color }]}>{status.label}</Text>
            <Text style={styles.orderDate}>{formatDateTime(order.createdAt)}</Text>
          </View>
          <View style={styles.amount}>
            <Text style={styles.total}>{rupees(order.totalAmount)}</Text>
            <View style={[styles.paymentPill, { backgroundColor: payment.background }]}>
              <Text style={[styles.paymentText, { color: payment.color }]}>{payment.label}</Text>
            </View>
          </View>
        </View>

        {onItsWay && <Progress status={order.orderStatus} />}

        <View style={styles.contents}>
          {named.map((item) => (
            <View key={item.id} style={styles.contentsRow}>
              <ItemPicture photo={item.productImage} product={productById(item.productId)} />
              <Text numberOfLines={1} style={styles.contentsText}>{`${item.productName} × ${item.quantity}`}</Text>
            </View>
          ))}
          {items.length > named.length && <Text style={styles.contentsMore}>{`+${items.length - named.length} more`}</Text>}
        </View>
      </Pressable>

      <View style={styles.cardActions}>
        <Pressable onPress={onToggle} style={({ pressed }) => [styles.detailsButton, pressed && { opacity: 0.7 }]}>
          <Text style={styles.detailsButtonText}>{expanded ? 'Hide details' : 'View details'}</Text>
          <Ionicons name={expanded ? 'chevron-up' : 'chevron-down'} size={15} color={DARK} />
        </Pressable>
        <Pressable
          onPress={onReorder}
          disabled={!canReorder}
          style={({ pressed }) => [styles.reorderButton, !canReorder && styles.buttonDisabled, pressed && { opacity: 0.7 }]}
        >
          <Ionicons name="repeat" size={16} color={DARK} />
          <Text style={styles.reorderText}>{canReorder ? 'Reorder' : 'Not available'}</Text>
        </Pressable>
      </View>

      {expanded && (
        <View style={styles.details}>
          <View style={styles.orderIdRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.orderNumber}>Order #KC{order.id}</Text>
              <Text style={styles.itemCount}>{itemCount} {itemCount === 1 ? 'item' : 'items'} · {order.paymentMethod === 'COD' ? 'Cash on Delivery' : 'UPI'}</Text>
            </View>
            <Pressable onPress={onCopyId} hitSlop={8} style={styles.copyButton}>
              <Ionicons name={copied ? 'checkmark' : 'copy-outline'} size={14} color={BLUE} />
              <Text style={styles.copyText}>{copied ? 'Copied' : 'Copy order ID'}</Text>
            </Pressable>
          </View>
          {order.orderStatus === 'cancelled' ? (
            <View style={styles.cancelledNote}>
              <Ionicons name="information-circle-outline" size={16} color="#B3261E" />
              <Text style={styles.cancelledText}>This order was cancelled.</Text>
            </View>
          ) : <Tracker status={order.orderStatus} />}

          <Text style={styles.detailsHeading}>Items</Text>
          {items.map((item) => (
            <View key={item.id} style={styles.itemRow}>
              <ItemPicture photo={item.productImage} product={productById(item.productId)} />
              <View style={{ flex: 1 }}>
                <Text numberOfLines={2} style={styles.itemName}>{item.productName}</Text>
                <Text style={styles.itemMeta}>
                  {item.quantity} × {rupees(item.price)}{item.unit ? ` · ${item.unit}` : ''}
                </Text>
                {item.selectedVariants ? <Text style={styles.itemMeta}>{item.selectedVariants}</Text> : null}
              </View>
              <Text style={styles.itemTotal}>{rupees(item.quantity * Number(item.price))}</Text>
            </View>
          ))}

          <Text style={styles.detailsHeading}>Delivery address</Text>
          <View style={styles.addressBox}>
            <Ionicons name="location-outline" size={18} color={BLUE} />
            <View style={{ flex: 1 }}>
              <Text style={styles.addressName}>{order.userName} · {order.userMobile}</Text>
              <Text style={styles.addressText}>{order.deliveryAddress}{order.pinCode ? ` – ${order.pinCode}` : ''}</Text>
            </View>
          </View>

          {(order.vehicleName || order.driver) && (
            <>
              <Text style={styles.detailsHeading}>Delivery vehicle</Text>
              <View style={styles.addressBox}>
                <MaterialCommunityIcons name={vehicleIcon(order.vehicleTypeId)} size={20} color={BLUE} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.addressName}>{order.vehicleName ?? 'Vehicle'}</Text>
                  <Text style={styles.addressText}>
                    {order.driver ? `${order.driver.name} · ${order.driver.vehicleNumber}` : onItsWay ? 'The shop will assign a driver' : ''}
                  </Text>
                </View>
                {order.driver && onItsWay && (
                  <Pressable
                    onPress={() => Linking.openURL(`tel:+91${order.driver!.mobile}`).catch(() => {})}
                    style={styles.callDriver}
                    accessibilityRole="button"
                    accessibilityLabel={`Call ${order.driver.name}`}
                  >
                    <Ionicons name="call" size={14} color={DARK} />
                    <Text style={styles.callDriverText}>Call</Text>
                  </Pressable>
                )}
              </View>
            </>
          )}

          <Text style={styles.detailsHeading}>Bill</Text>
          <View style={styles.billBox}>
            <BillRow label="Item total" value={rupees(subtotal)} />
            <BillRow label={order.vehicleName ? `Delivery (${order.vehicleName})` : 'Delivery'} value={delivery > 0 ? rupees(delivery) : 'FREE'} valueColor={delivery > 0 ? undefined : BLUE} />
            {couponDiscount > 0 && <BillRow label={`Coupon${order.couponCode ? ` (${order.couponCode})` : ''}`} value={`− ${rupees(couponDiscount)}`} valueColor={BLUE} />}
            {referralBonus > 0 && <BillRow label="Referral bonus" value={`− ${rupees(referralBonus)}`} valueColor={BLUE} />}
            {creditUsed > 0 && <BillRow label="Krishi credit" value={`− ${rupees(creditUsed)}`} valueColor={BLUE} />}
            <View style={styles.billDivider} />
            <BillRow label={order.paymentStatus === 'verified' ? 'Total paid' : 'Total'} value={rupees(order.totalAmount)} bold />
            <BillRow label="Payment" value={`${order.paymentMethod === 'COD' ? 'Cash on Delivery' : 'UPI'} · ${payment.label}`} />
          </View>
        </View>
      )}
    </View>
  );
}

// The photo from the order or the catalogue; without one, the product's emoji on its own colour
function ItemPicture({ photo, product }: { photo?: string | null; product: Product | undefined }) {
  const uri = photo || product?.imageUrl;
  return (
    <View style={[styles.picture, { backgroundColor: uri ? '#FFFFFF' : product?.color ?? '#F0F2F3' }]}>
      {uri
        ? <Image source={{ uri }} style={styles.pictureImage} resizeMode="contain" />
        : product?.emoji
          ? <Text style={styles.pictureEmoji}>{product.emoji}</Text>
          : <Ionicons name="cube-outline" size={20} color="#A0AAB2" />}
    </View>
  );
}

// How far along the order is: one piece of the bar for each step
function Progress({ status }: { status: OrderStatus }) {
  const currentIndex = STEPS.findIndex((step) => step.status === status);
  return (
    <View style={styles.progress}>
      {STEPS.map((step, index) => <View key={step.status} style={[styles.progressPiece, index <= currentIndex && styles.progressDone]} />)}
    </View>
  );
}

// Dots joined by lines: done steps in blue, the current one ringed, the rest grey.
// Each step is a column with its dot centred over its label, and half a line on either side reaching its neighbours.
function Tracker({ status }: { status: OrderStatus }) {
  const currentIndex = STEPS.findIndex((step) => step.status === status);

  return (
    <View style={styles.tracker}>
      {STEPS.map((step, index) => {
        const done = index <= currentIndex;
        const current = index === currentIndex;
        return (
          <View key={step.status} style={styles.trackerStep}>
            <View style={styles.trackerLineRow}>
              <View style={[styles.trackerBar, index === 0 && styles.trackerBarHidden, done && index > 0 && styles.trackerBarDone]} />
              <View style={[styles.trackerDot, done && styles.trackerDotDone, current && styles.trackerDotCurrent]}>
                {done && <Ionicons name="checkmark" size={9} color="#FFFFFF" />}
              </View>
              <View style={[styles.trackerBar, index === STEPS.length - 1 && styles.trackerBarHidden, index < currentIndex && styles.trackerBarDone]} />
            </View>
            <Text style={[styles.trackerLabel, done && styles.trackerLabelDone, current && styles.trackerLabelCurrent]}>{step.label}</Text>
          </View>
        );
      })}
    </View>
  );
}

function BillRow({ label, value, bold = false, valueColor }: { label: string; value: string; bold?: boolean; valueColor?: string }) {
  return (
    <View style={styles.billRow}>
      <Text style={[styles.billLabel, bold && styles.billBold]}>{label}</Text>
      <Text style={[styles.billValue, bold && styles.billBold, valueColor ? { color: valueColor } : null]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { backgroundColor: PAGE, flex: 1 },
  content: { paddingBottom: 158, paddingHorizontal: 12, paddingTop: 18 },
  header: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between', marginBottom: 16 },
  title: { color: DARK, fontSize: 21, fontWeight: '700' },

  emptyState: { alignItems: 'center', marginTop: 70, paddingHorizontal: 24 },
  emptyTitle: { color: DARK, fontSize: 18, fontWeight: '700', marginTop: 14 },
  emptyText: { color: MUTED, fontSize: 14, marginTop: 6, textAlign: 'center' },
  primaryButton: { backgroundColor: YELLOW, borderRadius: 10, marginTop: 20, paddingHorizontal: 22, paddingVertical: 12 },
  primaryButtonText: { color: DARK, fontSize: 14, fontWeight: '700' },

  summary: { alignItems: 'center', backgroundColor: YELLOW, borderRadius: 20, flexDirection: 'row', marginBottom: 16, paddingVertical: 18 },
  summaryFigure: { alignItems: 'center', flex: 1, paddingHorizontal: 6 },
  summaryDivider: { backgroundColor: 'rgba(31, 36, 48, 0.16)', height: 30, width: 1 },
  summaryValue: { color: DARK, fontSize: 21, fontWeight: '800' },
  summaryLabel: { color: 'rgba(31, 36, 48, 0.78)', fontSize: 12, fontWeight: '600', marginTop: 2 },

  filterRow: { gap: 8, marginBottom: 14, paddingRight: 4 },
  filterChip: { alignItems: 'center', backgroundColor: '#FFFFFF', borderRadius: 999, flexDirection: 'row', gap: 6, paddingHorizontal: 14, paddingVertical: 9 },
  filterChipSelected: { backgroundColor: DARK },
  filterText: { color: DARK, fontSize: 13, fontWeight: '600' },
  filterTextSelected: { color: '#FFFFFF' },
  filterCount: { alignItems: 'center', backgroundColor: '#F0F2F3', borderRadius: 999, minWidth: 20, paddingHorizontal: 6, paddingVertical: 1 },
  filterCountSelected: { backgroundColor: YELLOW },
  filterCountText: { color: MUTED, fontSize: 12, fontWeight: '700' },
  filterCountTextSelected: { color: DARK },
  noMatch: { color: MUTED, fontSize: 14, marginTop: 30, textAlign: 'center' },

  card: { backgroundColor: '#FFFFFF', borderRadius: 20, boxShadow: '0px 2px 10px rgba(31, 36, 48, 0.06)', marginBottom: 12, padding: 16 },
  cardTop: { alignItems: 'center', flexDirection: 'row', gap: 12 },
  statusIcon: { alignItems: 'center', borderRadius: 14, height: 44, justifyContent: 'center', width: 44 },
  statusText: { fontSize: 16, fontWeight: '700' },
  orderDate: { color: MUTED, fontSize: 12, marginTop: 2 },
  amount: { alignItems: 'flex-end', gap: 4 },
  total: { color: DARK, fontSize: 17, fontWeight: '800' },
  paymentPill: { borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 },
  paymentText: { fontSize: 11, fontWeight: '700' },

  progress: { flexDirection: 'row', gap: 5, marginTop: 14 },
  progressPiece: { backgroundColor: '#E8EBED', borderRadius: 3, flex: 1, height: 5 },
  progressDone: { backgroundColor: BLUE },

  contents: { gap: 8, marginTop: 14 },
  contentsRow: { alignItems: 'center', flexDirection: 'row', gap: 12 },
  contentsText: { color: '#3A4150', flex: 1, fontSize: 14 },
  contentsMore: { color: MUTED, fontSize: 12, marginLeft: 56 },

  cardActions: { flexDirection: 'row', gap: 10, marginTop: 16 },
  detailsButton: { alignItems: 'center', backgroundColor: '#F0F2F3', borderRadius: 12, flex: 1, flexDirection: 'row', gap: 4, justifyContent: 'center', paddingVertical: 11 },
  detailsButtonText: { color: DARK, fontSize: 13, fontWeight: '700' },
  reorderButton: { alignItems: 'center', backgroundColor: YELLOW, borderRadius: 12, flex: 1, flexDirection: 'row', gap: 6, justifyContent: 'center', paddingVertical: 11 },
  reorderText: { color: DARK, fontSize: 13, fontWeight: '700' },
  buttonDisabled: { backgroundColor: '#F0F2F3', opacity: 0.55 },

  orderIdRow: { alignItems: 'center', flexDirection: 'row', gap: 10 },
  orderNumber: { color: DARK, fontSize: 14, fontWeight: '700' },
  itemCount: { color: MUTED, fontSize: 12, marginTop: 2 },
  copyButton: { alignItems: 'center', flexDirection: 'row', gap: 4 },
  copyText: { color: BLUE, fontSize: 12, fontWeight: '700' },
  picture: { alignItems: 'center', borderColor: BORDER, borderRadius: 12, borderWidth: 1, height: 44, justifyContent: 'center', overflow: 'hidden', width: 44 },
  pictureImage: { height: '90%', width: '90%' },
  pictureEmoji: { fontSize: 22 },

  cancelledNote: { alignItems: 'center', backgroundColor: '#FBE9E7', borderRadius: 10, flexDirection: 'row', gap: 6, marginTop: 12, padding: 8 },
  cancelledText: { color: '#B3261E', fontSize: 12 },

  tracker: { flexDirection: 'row', marginTop: 14 },
  trackerStep: { alignItems: 'center', flex: 1 },
  trackerLineRow: { alignItems: 'center', alignSelf: 'stretch', flexDirection: 'row', height: 20 },
  trackerBar: { backgroundColor: '#E1E5E8', flex: 1, height: 3 },
  trackerBarHidden: { backgroundColor: 'transparent' },
  trackerBarDone: { backgroundColor: BLUE },
  trackerDot: { alignItems: 'center', backgroundColor: '#E1E5E8', borderRadius: 8, height: 16, justifyContent: 'center', width: 16 },
  trackerDotDone: { backgroundColor: BLUE },
  trackerDotCurrent: { borderColor: '#BDD0FF', borderRadius: 10, borderWidth: 3, height: 20, width: 20 },
  trackerLabel: { color: '#7A808C', fontSize: 11, marginTop: 4, textAlign: 'center' },
  trackerLabelDone: { color: MUTED },
  trackerLabelCurrent: { color: BLUE, fontWeight: '700' },

  details: { borderTopColor: BORDER, borderTopWidth: 1, marginTop: 16, paddingTop: 14 },
  detailsHeading: { color: MUTED, fontSize: 12, fontWeight: '700', letterSpacing: 0.5, marginBottom: 8, marginTop: 14, textTransform: 'uppercase' },
  itemRow: { alignItems: 'center', flexDirection: 'row', gap: 10, marginBottom: 10 },
  itemName: { color: DARK, fontSize: 13, fontWeight: '600' },
  itemMeta: { color: MUTED, fontSize: 12, marginTop: 2 },
  itemTotal: { color: DARK, fontSize: 13, fontWeight: '700' },

  addressBox: { alignItems: 'center', backgroundColor: PAGE, borderRadius: 12, flexDirection: 'row', gap: 8, padding: 10 },
  callDriver: { alignItems: 'center', backgroundColor: YELLOW, borderRadius: 999, flexDirection: 'row', gap: 5, paddingHorizontal: 12, paddingVertical: 7 },
  callDriverText: { color: DARK, fontSize: 13, fontWeight: '700' },
  addressName: { color: DARK, fontSize: 13, fontWeight: '700' },
  addressText: { color: MUTED, fontSize: 12, lineHeight: 17, marginTop: 2 },

  billBox: { backgroundColor: PAGE, borderRadius: 12, gap: 6, padding: 10 },
  billRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 10 },
  billLabel: { color: MUTED, fontSize: 13 },
  billValue: { color: DARK, flexShrink: 1, fontSize: 13, fontWeight: '600', textAlign: 'right' },
  billBold: { color: DARK, fontSize: 14, fontWeight: '700' },
  billDivider: { backgroundColor: '#E1E5E8', height: 1, marginVertical: 2 },
});
