import { useEffect, useMemo, useState } from 'react';
import {
  ArrowPathIcon,
  CheckCircleIcon,
  ChevronDownIcon,
  MagnifyingGlassIcon,
  XCircleIcon,
} from '@heroicons/react/24/outline';
import { useSearchParams } from 'react-router-dom';
import { adminApi, awaitingPayment } from '../api/adminApi';
import { RoutePanel } from '../components/RoutePanel';
import type { Driver, Order, OrderStats, OrderStatus } from '../api/adminApi';

const rupees = (amount: number | string) => `₹${Number(amount).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

const STATUS_LABELS: Record<OrderStatus, string> = {
  placed: 'Placed',
  confirmed: 'Confirmed',
  processing: 'Packing',
  shipped: 'Shipped',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
};

const STATUS_STYLES: Record<OrderStatus, string> = {
  placed: 'bg-blue-50 text-blue-700',
  confirmed: 'bg-indigo-50 text-indigo-700',
  processing: 'bg-amber-50 text-amber-700',
  shipped: 'bg-purple-50 text-purple-700',
  delivered: 'bg-green-50 text-green-700',
  cancelled: 'bg-gray-100 text-gray-500',
};

// The step an order moves to next, and the button that moves it there
const NEXT_STEP: Partial<Record<OrderStatus, { status: OrderStatus; label: string }>> = {
  placed: { status: 'confirmed', label: 'Confirm order' },
  confirmed: { status: 'processing', label: 'Start packing' },
  processing: { status: 'shipped', label: 'Mark as shipped' },
  shipped: { status: 'delivered', label: 'Mark as delivered' },
};

type Filter = 'all' | 'payment' | 'active' | 'delivered' | 'cancelled';

const isActive = (order: Order) => ['placed', 'confirmed', 'processing', 'shipped'].includes(order.orderStatus);

const FILTERS: { key: Filter; label: string; matches: (order: Order) => boolean }[] = [
  { key: 'all', label: 'All', matches: () => true },
  { key: 'payment', label: 'Check UPI payment', matches: awaitingPayment },
  { key: 'active', label: 'In progress', matches: isActive },
  { key: 'delivered', label: 'Delivered', matches: (order) => order.orderStatus === 'delivered' },
  { key: 'cancelled', label: 'Cancelled', matches: (order) => order.orderStatus === 'cancelled' },
];

export function Orders() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [stats, setStats] = useState<OrderStats | null>(null);
  const [loading, setLoading] = useState(true);
  // A link such as /orders?filter=payment (from the Dashboard) opens with that filter chosen
  const [searchParams] = useSearchParams();
  const [filter, setFilter] = useState<Filter>(() => {
    const asked = searchParams.get('filter');
    return FILTERS.some((item) => item.key === asked) ? (asked as Filter) : 'all';
  });
  const [search, setSearch] = useState('');
  const [openId, setOpenId] = useState<number | null>(null);
  // The order an action is running on, so its buttons can show progress and not be pressed twice
  const [busyId, setBusyId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  // For assigning a driver to an order
  const [drivers, setDrivers] = useState<Driver[]>([]);
  useEffect(() => { adminApi.getDrivers().then(setDrivers).catch(() => {}); }, []);

  // State is only set once the requests settle, so this is safe to start from an effect
  const load = () =>
    Promise.all([adminApi.getOrders(), adminApi.getOrderStats()])
      .then(([ordersData, statsData]) => {
        setOrders(ordersData);
        setStats(statsData);
        setError(null);
      })
      .catch(() => setError('Could not load orders. Check that the backend is running.'))
      .finally(() => setLoading(false));

  useEffect(() => { load(); }, []);

  const refresh = () => {
    setLoading(true);
    load();
  };

  const visibleOrders = useMemo(() => {
    const matcher = FILTERS.find((item) => item.key === filter)!.matches;
    const raw = search.trim().toLowerCase();
    // "#12" looks up that order number only; anything else also matches names and mobile numbers
    const byNumberOnly = raw.startsWith('#');
    const term = raw.replace(/^#/, '');
    return orders.filter((order) => matcher(order) && (
      !term ||
      String(order.id) === term ||
      (!byNumberOnly && (order.userName.toLowerCase().includes(term) || order.userMobile.includes(term)))
    ));
  }, [orders, filter, search]);

  // Runs an action, swaps the updated order into the list and refreshes the totals
  const act = async (order: Order, action: () => Promise<Order>) => {
    setBusyId(order.id);
    try {
      const updated = await action();
      setOrders((current) => current.map((item) => (item.id === updated.id ? { ...item, ...updated, items: item.items } : item)));
      adminApi.getOrderStats().then(setStats).catch(() => {});
      setError(null);
    } catch (err: any) {
      setError(err.response?.data?.error || `Could not update order #${order.id}. Please try again.`);
    } finally {
      setBusyId(null);
    }
  };

  const verifyPayment = (order: Order) => act(order, () => adminApi.verifyOrderPayment(order.id));
  const assignDriver = (order: Order, driverId: number) => act(order, () => adminApi.assignOrderDriver(order.id, driverId));
  const moveTo = (order: Order, status: OrderStatus) => act(order, () => adminApi.updateOrderStatus(order.id, status));
  const cancel = (order: Order) => {
    if (window.confirm(`Cancel order #${order.id} for ${order.userName}? The customer will see it as cancelled.`)) {
      moveTo(order, 'cancelled');
    }
  };

  if (loading && orders.length === 0) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="w-8 h-8 border-4 border-[#173B2B] border-t-transparent rounded-full animate-spin"></div>
      </div>
    );
  }

  return (
    <div>
      <div className="mb-6 flex items-start justify-between gap-4">
        <div>
          <h1 className="page-title">Orders</h1>
          <p className="page-subtitle">Confirm UPI payments and move each order from placed to delivered.</p>
        </div>
        <button onClick={refresh} className="btn-secondary flex items-center gap-2 shrink-0" disabled={loading}>
          <ArrowPathIcon className={`w-5 h-5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {stats && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
          <StatTile label="Total orders" value={String(stats.totalOrders)} />
          <StatTile label="UPI payments to check" value={String(orders.filter(awaitingPayment).length)} highlight={orders.some(awaitingPayment)} />
          <StatTile label="In progress" value={String(orders.filter(isActive).length)} />
          <StatTile label="Revenue (paid orders)" value={rupees(stats.totalRevenue)} />
        </div>
      )}

      {error && <div className="mb-4 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}

      <div className="card mb-4 flex flex-wrap items-center gap-3">
        <div className="flex flex-wrap gap-2">
          {FILTERS.map((item) => {
            const count = orders.filter(item.matches).length;
            return (
              <button
                key={item.key}
                onClick={() => setFilter(item.key)}
                className={`px-3 py-1.5 rounded-full text-sm border transition-colors ${filter === item.key ? 'bg-[#173B2B] text-white border-[#173B2B]' : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-50'}`}
              >
                {item.label} <span className="opacity-70">({count})</span>
              </button>
            );
          })}
        </div>
        <div className="relative ml-auto w-full sm:w-64">
          <MagnifyingGlassIcon className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Order #, name or mobile"
            className="input-field pl-9"
          />
        </div>
      </div>

      {visibleOrders.length === 0 ? (
        <div className="card text-center text-gray-400 py-12">
          {orders.length === 0 ? 'No orders yet.' : 'No orders match this filter.'}
        </div>
      ) : (
        <div className="space-y-3">
          {visibleOrders.map((order) => (
            <OrderCard
              key={order.id}
              order={order}
              open={openId === order.id}
              busy={busyId === order.id}
              onToggle={() => setOpenId(openId === order.id ? null : order.id)}
              onVerify={() => verifyPayment(order)}
              onMove={(status) => moveTo(order, status)}
              onCancel={() => cancel(order)}
              drivers={drivers}
              onAssignDriver={(driverId) => assignDriver(order, driverId)}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function StatTile({ label, value, highlight = false }: { label: string; value: string; highlight?: boolean }) {
  return (
    <div className={`card ${highlight ? 'ring-2 ring-amber-300' : ''}`}>
      <p className="text-sm text-gray-500">{label}</p>
      <p className="text-2xl font-bold text-gray-900 mt-1">{value}</p>
    </div>
  );
}

function OrderCard({ order, open, busy, onToggle, onVerify, onMove, onCancel, drivers, onAssignDriver }: {
  drivers: Driver[];
  onAssignDriver: (driverId: number) => void;
  order: Order;
  open: boolean;
  busy: boolean;
  onToggle: () => void;
  onVerify: () => void;
  onMove: (status: OrderStatus) => void;
  onCancel: () => void;
}) {
  const next = NEXT_STEP[order.orderStatus];
  const needsPayment = awaitingPayment(order);
  // A UPI order is only packed and sent once its money is confirmed
  const blockedByPayment = needsPayment && order.orderStatus !== 'placed';
  const canCancel = order.orderStatus !== 'delivered' && order.orderStatus !== 'cancelled';
  const placedAt = new Date(order.createdAt).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

  return (
    <div className="card p-0 overflow-hidden">
      <button onClick={onToggle} className="w-full flex flex-wrap items-center gap-x-6 gap-y-2 px-5 py-4 text-left hover:bg-gray-50">
        <div className="min-w-[90px]">
          <p className="font-semibold text-gray-900">#{order.id}</p>
          <p className="text-xs text-gray-500">{placedAt}</p>
        </div>
        <div className="flex-1 min-w-[160px]">
          <p className="text-gray-900">{order.userName}</p>
          <p className="text-xs text-gray-500">
            {order.userMobile} · {order.items.length} {order.items.length === 1 ? 'item' : 'items'}
            {order.vehicleName ? <> · <span className="font-medium text-gray-700">{order.vehicleName}</span></> : null}
          </p>
        </div>
        <p className="font-semibold text-gray-900 min-w-[90px]">{rupees(order.totalAmount)}</p>
        <PaymentBadge order={order} />
        <span className={`px-2.5 py-1 rounded-full text-xs font-medium ${STATUS_STYLES[order.orderStatus]}`}>{STATUS_LABELS[order.orderStatus]}</span>
        <ChevronDownIcon className={`w-5 h-5 text-gray-400 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div className="border-t border-gray-100 px-5 py-4 grid gap-6 md:grid-cols-2">
          <div>
            <h3 className="text-sm font-semibold text-gray-700 mb-2">Items</h3>
            <ul className="divide-y divide-gray-100">
              {order.items.map((item) => (
                <li key={item.id} className="py-2 flex justify-between gap-3 text-sm">
                  <span className="text-gray-800">
                    {item.productName}
                    {item.unit ? <span className="text-gray-400"> · {item.unit}</span> : null}
                    <span className="text-gray-500"> × {item.quantity}</span>
                  </span>
                  <span className="text-gray-900 whitespace-nowrap">{rupees(Number(item.price) * item.quantity)}</span>
                </li>
              ))}
            </ul>
            <div className="flex justify-between pt-2 mt-1 border-t border-gray-200 text-sm font-semibold">
              <span>Total</span>
              <span>{rupees(order.totalAmount)}</span>
            </div>
          </div>

          <div className="space-y-4">
            <div>
              <h3 className="text-sm font-semibold text-gray-700 mb-1">Deliver to</h3>
              <p className="text-sm text-gray-800">{order.userName} · {order.userMobile}</p>
              <p className="text-sm text-gray-600">{order.deliveryAddress} – {order.pinCode}</p>
            </div>
            {(order.vehicleName || order.driver) && (
              <DriverPicker order={order} drivers={drivers} busy={busy} onAssign={onAssignDriver} />
            )}
            <div>
              <h3 className="text-sm font-semibold text-gray-700 mb-1">Payment</h3>
              <p className="text-sm text-gray-600">
                {order.paymentMethod === 'COD' ? 'Cash on delivery' : 'UPI'}
                {order.upiTransactionNote ? <> · note <span className="font-mono text-gray-800">{order.upiTransactionNote}</span></> : null}
              </p>
              {needsPayment && (
                <p className="text-xs text-amber-700 mt-1">
                  Check your UPI app for {rupees(order.totalAmount)}{order.upiTransactionNote ? ` with note ${order.upiTransactionNote}` : ''} before confirming.
                </p>
              )}
            </div>

            <div className="flex flex-wrap gap-2">
              {needsPayment && (
                <button onClick={onVerify} disabled={busy} className="btn-primary flex items-center gap-2">
                  <CheckCircleIcon className="w-5 h-5" />
                  Payment received
                </button>
              )}
              {next && !blockedByPayment && !(needsPayment && next.status === 'confirmed') && (
                <button onClick={() => onMove(next.status)} disabled={busy} className="btn-primary">
                  {next.label}
                </button>
              )}
              {canCancel && (
                <button onClick={onCancel} disabled={busy} className="btn-danger flex items-center gap-2">
                  <XCircleIcon className="w-5 h-5" />
                  Cancel order
                </button>
              )}
            </div>
            {needsPayment && <p className="text-xs text-gray-400">Confirming the payment also confirms the order.</p>}
          </div>
        </div>
      )}
    </div>
  );
}

// The vehicle the customer chose, and which of the shop's drivers takes the order
function DriverPicker({ order, drivers, busy, onAssign }: { order: Order; drivers: Driver[]; busy: boolean; onAssign: (driverId: number) => void }) {
  const [chosen, setChosen] = useState(order.driverId ? String(order.driverId) : '');
  const [routeOpen, setRouteOpen] = useState(false);
  const finished = order.orderStatus === 'delivered' || order.orderStatus === 'cancelled';
  // Drivers with the chosen vehicle first; switched-off drivers can't be given new orders
  const choices = drivers
    .filter((driver) => driver.isActive || driver.id === order.driverId)
    .sort((a, b) => Number(b.vehicleTypeId === order.vehicleTypeId) - Number(a.vehicleTypeId === order.vehicleTypeId) || a.name.localeCompare(b.name));

  return (
    <div>
      <h3 className="text-sm font-semibold text-gray-700 mb-1">Vehicle & driver</h3>
      <p className="text-sm text-gray-600">
        {order.vehicleName ?? 'Not chosen'}
        {order.deliveryFee !== null ? <> · delivery {order.deliveryFee > 0 ? rupees(order.deliveryFee) : 'free'}</> : null}
        {order.distanceKm !== null ? <> · {Number(order.distanceKm.toFixed(1))} km from the shop{order.distanceSource === 'straight' ? ' (estimate)' : ''}</> : order.vehicleName ? <> · location not pinned</> : null}
      </p>
      {order.driver && (
        <p className="text-sm text-gray-800">
          Driver: {order.driver.name}, <a className="text-[#173B2B] hover:underline" href={`tel:${order.driver.mobile}`}>{order.driver.mobile}</a>, {order.driver.vehicleNumber}
        </p>
      )}
      {!finished && (
        <div className="mt-2 flex gap-2">
          <select className="input-field" value={chosen} onChange={(event) => setChosen(event.target.value)} disabled={busy}>
            <option value="">Choose a driver</option>
            {choices.map((driver) => (
              <option key={driver.id} value={driver.id}>
                {driver.name} · {driver.vehicleType?.name ?? driver.vehicleTypeId}{driver.vehicleTypeId === order.vehicleTypeId ? ' ✓' : ''}
              </option>
            ))}
          </select>
          <button className="btn-secondary shrink-0" disabled={busy || !chosen || Number(chosen) === order.driverId} onClick={() => onAssign(Number(chosen))}>
            {order.driverId ? 'Change' : 'Assign'}
          </button>
        </div>
      )}
      {!finished && choices.length === 0 && <p className="mt-1 text-xs text-gray-500">No active drivers. Add one on the Drivers page.</p>}
      <button className="btn-secondary mt-2" onClick={() => setRouteOpen(true)}>Route & checklist{order.routeKm !== null ? ` · ${Number(order.routeKm.toFixed(1))} km` : ''}</button>
      {routeOpen && <RoutePanel kind="order" id={order.id} onClose={() => setRouteOpen(false)} />}
    </div>
  );
}

function PaymentBadge({ order }: { order: Order }) {
  if (order.paymentStatus === 'verified') {
    return <span className="px-2.5 py-1 rounded-full text-xs font-medium bg-green-50 text-green-700">{order.paymentMethod} · Paid</span>;
  }
  if (order.paymentMethod === 'COD') {
    return <span className="px-2.5 py-1 rounded-full text-xs font-medium bg-gray-100 text-gray-600">COD · Collect on delivery</span>;
  }
  if (order.paymentStatus === 'submitted') {
    return <span className="px-2.5 py-1 rounded-full text-xs font-medium bg-amber-100 text-amber-800">UPI · Customer says paid</span>;
  }
  return <span className="px-2.5 py-1 rounded-full text-xs font-medium bg-amber-50 text-amber-700">UPI · Not paid yet</span>;
}
