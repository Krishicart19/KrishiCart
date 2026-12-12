import { useCallback, useEffect, useMemo, useState } from 'react';
import type { ComponentProps } from 'react';
import { ActivityIndicator, Image, Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../components/Typography';
import * as Clipboard from 'expo-clipboard';
import { BackButton } from '../components/BackButton';
import { Ionicons } from '@expo/vector-icons';

import { api, Order } from '../api';
import { useAuth } from '../context/AuthContext';

type IoniconName = ComponentProps<typeof Ionicons>['name'];
type OrderStatus = Order['orderStatus'];
type Filter = 'all' | 'active' | 'delivered' | 'cancelled';

const DARK = '#173B2B';
const GREEN = '#1B7F3A';
const MUTED = '#738078';
const BORDER = '#E8EDF2';
const YELLOW = '#FFC107';

const STATUS: Record<OrderStatus, { label: string; icon: IoniconName; background: string; color: string }> = {
  placed: { label: 'Placed', icon: 'receipt-outline', background: '#F3E5F5', color: '#6A1B9A' },
  confirmed: { label: 'Confirmed', icon: 'checkmark-circle-outline', background: '#E8F1FF', color: '#1E4E8C' },
  processing: { label: 'Packing', icon: 'cube-outline', background: '#FFF3E0', color: '#8A4B00' },
  shipped: { label: 'On the way', icon: 'car-outline', background: '#FDECC8', color: '#7A5200' },
  delivered: { label: 'Delivered', icon: 'checkmark-done-circle-outline', background: '#E4F3D8', color: '#2E6B1F' },
  cancelled: { label: 'Cancelled', icon: 'close-circle-outline', background: '#FFEBEE', color: '#B3261E' },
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
  if (order.paymentStatus === 'verified') return { label: 'Paid', background: '#E4F3D8', color: '#2E6B1F' };
  if (order.paymentStatus === 'failed') return { label: 'Payment failed', background: '#FFEBEE', color: '#B3261E' };
  if (order.paymentMethod === 'COD') return { label: 'Pay on delivery', background: '#F1F3F5', color: '#4A5560' };
  if (order.paymentStatus === 'submitted') return { label: 'Verifying payment', background: '#E8F1FF', color: '#1E4E8C' };
  return { label: 'Payment pending', background: '#FFF3E0', color: '#8A4B00' };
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
  // Whether a product from an old order is still in the catalogue, so it can be reordered
  isAvailable: (productId: string) => boolean;
};

// The user's orders: a summary, filter chips, and a card per order with a delivery tracker.
// Tapping a card opens its details: every item, the delivery address, the bill and actions.
export function OrdersScreen({ onBack, onReorder, isAvailable }: OrdersScreenProps) {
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
    <ScrollView
      style={styles.page}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} colors={[GREEN]} tintColor={GREEN} />}
    >
      <View style={styles.header}>
        <BackButton onPress={onBack} />
        <Text style={styles.title}>Your orders</Text>
        <Pressable onPress={refresh} style={styles.roundButton} accessibilityLabel="Refresh orders">
          <Ionicons name="refresh" size={20} color="#1F2933" />
        </Pressable>
      </View>

      {loading ? (
        <ActivityIndicator size="large" color={GREEN} style={{ marginTop: 60 }} />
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
          <View style={styles.summaryRow}>
            <SummaryTile icon="receipt-outline" value={String(summary.count)} label={summary.count === 1 ? 'Order' : 'Orders'} />
            <SummaryTile icon="wallet-outline" value={rupees(summary.spent)} label="Total spent" />
            <SummaryTile icon="time-outline" value={String(summary.active)} label="In progress" highlight={summary.active > 0} />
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
                canReorder={order.items?.some((item) => isAvailable(item.productId)) ?? false}
              />
            ))
          )}
        </>
      )}
    </ScrollView>
  );
}

function SummaryTile({ icon, value, label, highlight = false }: { icon: IoniconName; value: string; label: string; highlight?: boolean }) {
  return (
    <View style={[styles.summaryTile, highlight && styles.summaryTileHighlight]}>
      <Ionicons name={icon} size={18} color={GREEN} />
      <Text numberOfLines={1} adjustsFontSizeToFit style={styles.summaryValue}>{value}</Text>
      <Text style={styles.summaryLabel}>{label}</Text>
    </View>
  );
}

type OrderCardProps = {
  order: Order;
  expanded: boolean;
  copied: boolean;
  canReorder: boolean;
  onToggle: () => void;
  onCopyId: () => void;
  onReorder: () => void;
};

function OrderCard({ order, expanded, copied, canReorder, onToggle, onCopyId, onReorder }: OrderCardProps) {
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
  const thumbnails = items.slice(0, 4);

  return (
    <View style={styles.card}>
      <Pressable onPress={onToggle}>
        <View style={styles.cardTop}>
          <View style={{ flex: 1 }}>
            <Text style={styles.orderNumber}>Order #KC{order.id}</Text>
            <Text style={styles.orderDate}>{formatDateTime(order.createdAt)}</Text>
          </View>
          <View style={[styles.statusPill, { backgroundColor: status.background }]}>
            <Ionicons name={status.icon} size={13} color={status.color} />
            <Text style={[styles.statusText, { color: status.color }]}>{status.label}</Text>
          </View>
        </View>

        {/* First few items as pictures, then a "+N" for the rest */}
        <View style={styles.thumbRow}>
          {thumbnails.map((item) => (
            <View key={item.id} style={styles.thumb}>
              {item.productImage
                ? <Image source={{ uri: item.productImage }} style={styles.thumbImage} resizeMode="contain" />
                : <Ionicons name="cube-outline" size={20} color="#A0AAB2" />}
            </View>
          ))}
          {items.length > thumbnails.length && (
            <View style={[styles.thumb, styles.thumbMore]}>
              <Text style={styles.thumbMoreText}>+{items.length - thumbnails.length}</Text>
            </View>
          )}
        </View>

        <View style={styles.cardBottom}>
          <View style={{ flex: 1 }}>
            <Text style={styles.total}>{rupees(order.totalAmount)}</Text>
            <Text style={styles.itemCount}>{itemCount} {itemCount === 1 ? 'item' : 'items'} · {order.paymentMethod === 'COD' ? 'Cash on Delivery' : 'UPI'}</Text>
          </View>
          <View style={[styles.paymentPill, { backgroundColor: payment.background }]}>
            <Text style={[styles.paymentText, { color: payment.color }]}>{payment.label}</Text>
          </View>
        </View>

        {order.orderStatus === 'cancelled' ? (
          <View style={styles.cancelledNote}>
            <Ionicons name="information-circle-outline" size={16} color="#B3261E" />
            <Text style={styles.cancelledText}>This order was cancelled.</Text>
          </View>
        ) : (
          <Tracker status={order.orderStatus} />
        )}

        <View style={styles.toggleRow}>
          <Text style={styles.toggleText}>{expanded ? 'Hide details' : 'View details'}</Text>
          <Ionicons name={expanded ? 'chevron-up' : 'chevron-down'} size={16} color={GREEN} />
        </View>
      </Pressable>

      {expanded && (
        <View style={styles.details}>
          <Text style={styles.detailsHeading}>Items</Text>
          {items.map((item) => (
            <View key={item.id} style={styles.itemRow}>
              <View style={styles.itemThumb}>
                {item.productImage
                  ? <Image source={{ uri: item.productImage }} style={styles.thumbImage} resizeMode="contain" />
                  : <Ionicons name="cube-outline" size={18} color="#A0AAB2" />}
              </View>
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
            <Ionicons name="location-outline" size={18} color={GREEN} />
            <View style={{ flex: 1 }}>
              <Text style={styles.addressName}>{order.userName} · {order.userMobile}</Text>
              <Text style={styles.addressText}>{order.deliveryAddress}{order.pinCode ? ` – ${order.pinCode}` : ''}</Text>
            </View>
          </View>

          <Text style={styles.detailsHeading}>Bill</Text>
          <View style={styles.billBox}>
            <BillRow label="Item total" value={rupees(subtotal)} />
            <BillRow label="Delivery" value={delivery > 0 ? rupees(delivery) : 'FREE'} valueColor={delivery > 0 ? undefined : GREEN} />
            {couponDiscount > 0 && <BillRow label={`Coupon${order.couponCode ? ` (${order.couponCode})` : ''}`} value={`− ${rupees(couponDiscount)}`} valueColor={GREEN} />}
            {referralBonus > 0 && <BillRow label="Referral bonus" value={`− ${rupees(referralBonus)}`} valueColor={GREEN} />}
            {creditUsed > 0 && <BillRow label="Krishi credit" value={`− ${rupees(creditUsed)}`} valueColor={GREEN} />}
            <View style={styles.billDivider} />
            <BillRow label={order.paymentStatus === 'verified' ? 'Total paid' : 'Total'} value={rupees(order.totalAmount)} bold />
            <BillRow label="Payment" value={`${order.paymentMethod === 'COD' ? 'Cash on Delivery' : 'UPI'} · ${payment.label}`} />
          </View>

          <View style={styles.actions}>
            <Pressable onPress={onCopyId} style={styles.secondaryButton}>
              <Ionicons name={copied ? 'checkmark' : 'copy-outline'} size={16} color={DARK} />
              <Text style={styles.secondaryButtonText}>{copied ? 'Copied' : 'Copy order ID'}</Text>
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
        </View>
      )}
    </View>
  );
}

// Dots joined by lines: done steps in green, the current one ringed, the rest grey.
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
  page: { backgroundColor: '#F6F8FA', flex: 1 },
  content: { paddingBottom: 158, paddingHorizontal: 12, paddingTop: 18 },
  header: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between', marginBottom: 16 },
  roundButton: { alignItems: 'center', backgroundColor: '#FFFFFF', borderRadius: 20, boxShadow: '0px 3px 8px rgba(31, 41, 51, 0.15)', elevation: 4, height: 40, justifyContent: 'center', width: 40 },
  title: { color: DARK, fontSize: 21, fontWeight: '700' },

  emptyState: { alignItems: 'center', marginTop: 70, paddingHorizontal: 24 },
  emptyTitle: { color: DARK, fontSize: 18, fontWeight: '700', marginTop: 14 },
  emptyText: { color: MUTED, fontSize: 14, marginTop: 6, textAlign: 'center' },
  primaryButton: { backgroundColor: '#FFC107', borderRadius: 10, marginTop: 20, paddingHorizontal: 22, paddingVertical: 12 },
  primaryButtonText: { color: DARK, fontSize: 14, fontWeight: '700' },

  summaryRow: { flexDirection: 'row', gap: 8, marginBottom: 14 },
  // Yellow tiles with green text; the highlighted one gets a green outline
  summaryTile: { backgroundColor: YELLOW, borderColor: YELLOW, borderRadius: 14, borderWidth: 2, flex: 1, gap: 4, padding: 10 },
  summaryTileHighlight: { borderColor: GREEN },
  summaryValue: { color: GREEN, fontSize: 16, fontWeight: '700' },
  summaryLabel: { color: DARK, fontSize: 12 },

  filterRow: { gap: 8, marginBottom: 14, paddingRight: 4 },
  filterChip: { alignItems: 'center', backgroundColor: '#FFFFFF', borderColor: BORDER, borderRadius: 999, borderWidth: 1, flexDirection: 'row', gap: 6, paddingHorizontal: 12, paddingVertical: 7 },
  filterChipSelected: { backgroundColor: DARK, borderColor: DARK },
  filterText: { color: DARK, fontSize: 13, fontWeight: '600' },
  filterTextSelected: { color: '#FFFFFF' },
  filterCount: { alignItems: 'center', backgroundColor: '#EEF1F4', borderRadius: 999, minWidth: 20, paddingHorizontal: 6, paddingVertical: 1 },
  filterCountSelected: { backgroundColor: '#FFC107' },
  filterCountText: { color: MUTED, fontSize: 12, fontWeight: '700' },
  filterCountTextSelected: { color: DARK },
  noMatch: { color: MUTED, fontSize: 14, marginTop: 30, textAlign: 'center' },

  card: { backgroundColor: '#FFFFFF', borderColor: BORDER, borderRadius: 16, borderWidth: 1, marginBottom: 12, padding: 14 },
  cardTop: { alignItems: 'flex-start', flexDirection: 'row', gap: 8 },
  orderNumber: { color: DARK, fontSize: 15, fontWeight: '700' },
  orderDate: { color: MUTED, fontSize: 12, marginTop: 2 },
  statusPill: { alignItems: 'center', borderRadius: 999, flexDirection: 'row', gap: 4, paddingHorizontal: 9, paddingVertical: 5 },
  statusText: { fontSize: 12, fontWeight: '700' },

  thumbRow: { flexDirection: 'row', gap: 8, marginTop: 12 },
  thumb: { alignItems: 'center', backgroundColor: '#FFFFFF', borderColor: BORDER, borderRadius: 10, borderWidth: 1, height: 46, justifyContent: 'center', overflow: 'hidden', width: 46 },
  thumbImage: { height: '90%', width: '90%' },
  thumbMore: { backgroundColor: '#F1F3F5' },
  thumbMoreText: { color: MUTED, fontSize: 13, fontWeight: '700' },

  cardBottom: { alignItems: 'center', flexDirection: 'row', marginTop: 12 },
  total: { color: DARK, fontSize: 17, fontWeight: '700' },
  itemCount: { color: MUTED, fontSize: 12, marginTop: 2 },
  paymentPill: { borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4 },
  paymentText: { fontSize: 12, fontWeight: '700' },

  cancelledNote: { alignItems: 'center', backgroundColor: '#FFF5F5', borderRadius: 10, flexDirection: 'row', gap: 6, marginTop: 12, padding: 8 },
  cancelledText: { color: '#B3261E', fontSize: 12 },

  tracker: { flexDirection: 'row', marginTop: 14 },
  trackerStep: { alignItems: 'center', flex: 1 },
  trackerLineRow: { alignItems: 'center', alignSelf: 'stretch', flexDirection: 'row', height: 20 },
  trackerBar: { backgroundColor: '#DDE2E6', flex: 1, height: 3 },
  trackerBarHidden: { backgroundColor: 'transparent' },
  trackerBarDone: { backgroundColor: GREEN },
  trackerDot: { alignItems: 'center', backgroundColor: '#DDE2E6', borderRadius: 8, height: 16, justifyContent: 'center', width: 16 },
  trackerDotDone: { backgroundColor: GREEN },
  trackerDotCurrent: { borderColor: '#BFE3C9', borderRadius: 10, borderWidth: 3, height: 20, width: 20 },
  trackerLabel: { color: '#7A847F', fontSize: 11, marginTop: 4, textAlign: 'center' },
  trackerLabelDone: { color: MUTED },
  trackerLabelCurrent: { color: GREEN, fontWeight: '700' },

  toggleRow: { alignItems: 'center', borderTopColor: '#F0F2F4', borderTopWidth: 1, flexDirection: 'row', gap: 4, justifyContent: 'center', marginTop: 12, paddingTop: 10 },
  toggleText: { color: GREEN, fontSize: 13, fontWeight: '700' },

  details: { marginTop: 4 },
  detailsHeading: { color: MUTED, fontSize: 12, fontWeight: '700', letterSpacing: 0.5, marginBottom: 8, marginTop: 14, textTransform: 'uppercase' },
  itemRow: { alignItems: 'center', flexDirection: 'row', gap: 10, marginBottom: 10 },
  itemThumb: { alignItems: 'center', backgroundColor: '#FFFFFF', borderColor: BORDER, borderRadius: 8, borderWidth: 1, height: 42, justifyContent: 'center', overflow: 'hidden', width: 42 },
  itemName: { color: DARK, fontSize: 13, fontWeight: '600' },
  itemMeta: { color: MUTED, fontSize: 12, marginTop: 2 },
  itemTotal: { color: DARK, fontSize: 13, fontWeight: '700' },

  addressBox: { backgroundColor: '#F6F8FA', borderRadius: 12, flexDirection: 'row', gap: 8, padding: 10 },
  addressName: { color: DARK, fontSize: 13, fontWeight: '700' },
  addressText: { color: MUTED, fontSize: 12, lineHeight: 17, marginTop: 2 },

  billBox: { backgroundColor: '#F6F8FA', borderRadius: 12, gap: 6, padding: 10 },
  billRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 10 },
  billLabel: { color: MUTED, fontSize: 13 },
  billValue: { color: DARK, flexShrink: 1, fontSize: 13, fontWeight: '600', textAlign: 'right' },
  billBold: { color: DARK, fontSize: 14, fontWeight: '700' },
  billDivider: { backgroundColor: '#E2E6EA', height: 1, marginVertical: 2 },

  actions: { flexDirection: 'row', gap: 10, marginTop: 16 },
  secondaryButton: { alignItems: 'center', borderColor: BORDER, borderRadius: 10, borderWidth: 1, flex: 1, flexDirection: 'row', gap: 6, justifyContent: 'center', paddingVertical: 11 },
  secondaryButtonText: { color: DARK, fontSize: 13, fontWeight: '600' },
  reorderButton: { alignItems: 'center', backgroundColor: '#FFC107', borderRadius: 10, flex: 1, flexDirection: 'row', gap: 6, justifyContent: 'center', paddingVertical: 11 },
  reorderText: { color: DARK, fontSize: 13, fontWeight: '700' },
  buttonDisabled: { opacity: 0.45 },
});
