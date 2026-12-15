import { useEffect, useState } from 'react';
import type { ComponentType, SVGProps } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRightIcon,
  BanknotesIcon,
  CheckCircleIcon,
  CubeIcon,
  MegaphoneIcon,
  PhotoIcon,
  PlusIcon,
  ShoppingBagIcon,
  TagIcon,
  UsersIcon,
  ClipboardDocumentCheckIcon,
  ArchiveBoxIcon,
} from '@heroicons/react/24/outline';
import { adminApi, awaitingPayment } from '../api/adminApi';
import type { DashboardStats, Order, OrderStats, Product } from '../api/adminApi';
import { useAuth } from '../context/useAuth';

type Icon = ComponentType<SVGProps<SVGSVGElement>>;

const rupees = (amount: number | string) => `₹${Number(amount).toLocaleString('en-IN')}`;

const STATUS_LABEL: Record<Order['orderStatus'], { text: string; style: string }> = {
  placed: { text: 'New', style: 'bg-amber-50 text-amber-700 ring-amber-200' },
  confirmed: { text: 'Confirmed', style: 'bg-blue-50 text-blue-700 ring-blue-200' },
  processing: { text: 'Packing', style: 'bg-indigo-50 text-indigo-700 ring-indigo-200' },
  shipped: { text: 'On the way', style: 'bg-violet-50 text-violet-700 ring-violet-200' },
  delivered: { text: 'Delivered', style: 'bg-emerald-50 text-emerald-700 ring-emerald-200' },
  cancelled: { text: 'Cancelled', style: 'bg-gray-100 text-gray-600 ring-gray-200' },
};

function greeting(now: Date) {
  const hour = now.getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

export function Dashboard() {
  const { admin } = useAuth();
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [orderStats, setOrderStats] = useState<OrderStats | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  // Read once when the page opens, for the greeting and the date
  const [now] = useState(() => new Date());

  useEffect(() => {
    // Each part shows what it got; one failing request doesn't blank the whole page
    Promise.allSettled([
      adminApi.getDashboardStats().then(setStats),
      adminApi.getOrderStats().then(setOrderStats),
      adminApi.getOrders().then(setOrders),
      adminApi.getProducts({ limit: 500 }).then((result) => setProducts(result.products)),
    ]).finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center">
        <div className="h-10 w-10 animate-spin rounded-full border-4 border-[#173B2B] border-t-transparent"></div>
      </div>
    );
  }

  const newOrders = orders.filter((order) => order.orderStatus === 'placed').length;
  const withoutPhoto = products.filter((product) => !product.imageUrl && !(product.images?.length)).length;
  // 0 means the stock was never entered; the app still lets customers order those
  const stockNotEntered = products.filter((product) => !product.stock).length;
  const paymentsToCheck = orders.filter(awaitingPayment).length;

  const tasks: { show: boolean; icon: Icon; title: string; detail: string; link: string; tone: string }[] = [
    { show: paymentsToCheck > 0, icon: BanknotesIcon, title: `${paymentsToCheck} UPI payment${paymentsToCheck === 1 ? '' : 's'} to check`, detail: 'Match each one in your bank app, then mark it paid.', link: '/orders?filter=payment', tone: 'bg-amber-50 text-amber-700' },
    { show: newOrders > 0, icon: ClipboardDocumentCheckIcon, title: `${newOrders} new order${newOrders === 1 ? '' : 's'} to confirm`, detail: 'Confirm them so customers know you are on it.', link: '/orders?filter=active', tone: 'bg-blue-50 text-blue-700' },
    { show: withoutPhoto > 0, icon: PhotoIcon, title: `${withoutPhoto} product${withoutPhoto === 1 ? '' : 's'} without a photo`, detail: 'Products with photos sell better.', link: '/products', tone: 'bg-violet-50 text-violet-700' },
    { show: stockNotEntered > 0, icon: ArchiveBoxIcon, title: `Stock not entered for ${stockNotEntered} product${stockNotEntered === 1 ? '' : 's'}`, detail: 'They can still be ordered; enter stock to keep track.', link: '/products', tone: 'bg-gray-100 text-gray-700' },
  ].filter((task) => task.show);

  const figures: { label: string; value: string; icon: Icon; link?: string }[] = [
    { label: 'Orders', value: String(orderStats?.totalOrders ?? orders.length), icon: ShoppingBagIcon, link: '/orders' },
    { label: 'Revenue (paid)', value: rupees(orderStats?.totalRevenue ?? 0), icon: BanknotesIcon, link: '/orders' },
    { label: 'Products', value: String(stats?.products.totalProducts ?? products.length), icon: CubeIcon, link: '/products' },
    { label: 'Customers', value: String(stats?.users ?? 0), icon: UsersIcon },
  ];

  const actions: { label: string; hint: string; icon: Icon; link: string }[] = [
    { label: 'Add product', hint: 'Name, price, photo', icon: CubeIcon, link: '/products/new' },
    { label: 'Add category', hint: 'Under a heading', icon: TagIcon, link: '/categories/new' },
    { label: 'Edit ads', hint: 'Banners & tiles', icon: MegaphoneIcon, link: '/promotions' },
    { label: 'See orders', hint: 'Payments & delivery', icon: ShoppingBagIcon, link: '/orders' },
  ];

  const recentOrders = [...orders].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 5);

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-medium text-gray-500">
            {now.toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })}
          </p>
          <h1 className="page-title mt-1">{greeting(now)}, {admin?.name ?? 'there'}</h1>
        </div>
        <Link to="/products/new" className="btn-primary self-start sm:self-auto">
          <PlusIcon className="h-5 w-5" /> Add product
        </Link>
      </div>

      {/* What to do next, most urgent first; a calm message when there is nothing */}
      <section>
        <h2 className="mb-3 text-sm font-semibold text-gray-900">Needs your attention</h2>
        {tasks.length === 0 ? (
          <div className="card flex items-center gap-3 py-5">
            <CheckCircleIcon className="h-6 w-6 text-emerald-600" />
            <p className="text-sm font-medium text-gray-700">All caught up. Nothing is waiting for you.</p>
          </div>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {tasks.map((task) => (
              <Link key={task.title} to={task.link} className="card group flex items-center gap-4 p-4 transition hover:border-gray-300 hover:shadow-md">
                <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${task.tone}`}>
                  <task.icon className="h-6 w-6" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-gray-900">{task.title}</p>
                  <p className="text-sm text-gray-500">{task.detail}</p>
                </div>
                <ArrowRightIcon className="h-5 w-5 text-gray-300 transition group-hover:translate-x-0.5 group-hover:text-gray-500" />
              </Link>
            ))}
          </div>
        )}
      </section>

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {figures.map((figure) => {
          const body = (
            <>
              <div className="flex items-center justify-between">
                <p className="text-sm font-medium text-gray-500">{figure.label}</p>
                <figure.icon className="h-5 w-5 text-gray-400" />
              </div>
              <p className="mt-3 text-2xl font-bold tracking-tight text-gray-900 sm:text-3xl">{figure.value}</p>
            </>
          );
          return figure.link ? (
            <Link key={figure.label} to={figure.link} className="card p-5 transition hover:border-gray-300 hover:shadow-md">{body}</Link>
          ) : (
            <div key={figure.label} className="card p-5">{body}</div>
          );
        })}
      </section>

      <div className="grid gap-6 lg:grid-cols-5">
        <section className="card p-0 lg:col-span-3">
          <div className="flex items-center justify-between px-6 pt-5 pb-3">
            <h2 className="text-sm font-semibold text-gray-900">Recent orders</h2>
            <Link to="/orders" className="text-sm font-semibold text-[#1B7F3A] hover:underline">View all</Link>
          </div>
          {recentOrders.length === 0 ? (
            <p className="px-6 pb-6 text-sm text-gray-500">No orders yet.</p>
          ) : (
            <ul className="divide-y divide-gray-100">
              {recentOrders.map((order) => {
                const status = STATUS_LABEL[order.orderStatus];
                return (
                  <li key={order.id}>
                    <Link to="/orders" className="flex items-center gap-4 px-6 py-3.5 transition-colors hover:bg-gray-50">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#FFF6CC] text-sm font-bold text-[#173B2B]">
                        {order.userName?.charAt(0).toUpperCase() || '#'}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-gray-900">{order.userName} <span className="font-normal text-gray-400">#{order.id}</span></p>
                        <p className="text-xs text-gray-500">
                          {new Date(order.createdAt).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}
                          {' · '}{order.paymentMethod}
                        </p>
                      </div>
                      <span className={`hidden rounded-full px-2.5 py-1 text-xs font-semibold ring-1 sm:inline ${status.style}`}>{status.text}</span>
                      <p className="w-20 text-right text-sm font-bold text-gray-900">{rupees(order.totalAmount)}</p>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className="lg:col-span-2">
          <h2 className="mb-3 text-sm font-semibold text-gray-900">Quick actions</h2>
          <div className="grid grid-cols-2 gap-3">
            {actions.map((action) => (
              <Link key={action.label} to={action.link} className="card group p-4 transition hover:border-[#173B2B]/30 hover:shadow-md">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#173B2B]/5 text-[#173B2B] transition group-hover:bg-[#FFD60A]">
                  <action.icon className="h-5 w-5" />
                </div>
                <p className="mt-3 text-sm font-semibold text-gray-900">{action.label}</p>
                <p className="text-xs text-gray-500">{action.hint}</p>
              </Link>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
