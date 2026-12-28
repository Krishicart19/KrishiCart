import { NavLink } from 'react-router-dom';
import {
  HomeIcon,
  ShoppingBagIcon,
  CubeIcon,
  TagIcon,
  MegaphoneIcon,
  UsersIcon,
  KeyIcon,
  TruckIcon,
  CurrencyRupeeIcon,
  MapIcon,
  MapPinIcon,
  ArrowRightOnRectangleIcon,
  XMarkIcon,
} from '@heroicons/react/24/outline';
import type { ComponentType, SVGProps } from 'react';
import { useAuth } from '../context/useAuth';

type NavItem = { name: string; href: string; icon: ComponentType<SVGProps<SVGSVGElement>>; hint: string };

// Grouped by what the owner is doing; the hint shows under the name so each page explains itself
const groups: { title: string; ownerOnly?: boolean; items: NavItem[] }[] = [
  { title: 'Overview', items: [{ name: 'Dashboard', href: '/', icon: HomeIcon, hint: 'Today at a glance' }] },
  {
    title: 'Shop',
    items: [
      { name: 'Orders', href: '/orders', icon: ShoppingBagIcon, hint: 'Payments & delivery' },
      { name: 'Products', href: '/products', icon: CubeIcon, hint: 'Prices, photos, stock' },
      { name: 'Categories', href: '/categories', icon: TagIcon, hint: 'Headings & groups' },
      { name: 'Promotions', href: '/promotions', icon: MegaphoneIcon, hint: 'Ads on the app' },
    ],
  },
  {
    title: 'Transport',
    items: [
      { name: 'Trips', href: '/trips', icon: MapIcon, hint: 'NammaGadi bookings' },
      { name: 'Drivers', href: '/drivers', icon: TruckIcon, hint: 'Who delivers, which vehicle' },
      { name: 'Vehicle rates', href: '/vehicle-rates', icon: CurrencyRupeeIcon, hint: 'Fares by vehicle & km' },
      { name: 'Places', href: '/places', icon: MapPinIcon, hint: 'Shop & godowns on the map' },
    ],
  },
  // Customer passwords and admin accounts are for the owner only
  {
    title: 'People',
    ownerOnly: true,
    items: [
      { name: 'Customers', href: '/customers', icon: KeyIcon, hint: 'Reset a forgotten password' },
      { name: 'Admins', href: '/admins', icon: UsersIcon, hint: 'Who can sign in' },
    ],
  },
];

export function Sidebar({ open, onClose, paymentsToCheck, newTrips }: { open: boolean; onClose: () => void; paymentsToCheck: number; newTrips: number }) {
  const { admin, logout } = useAuth();
  const visibleGroups = groups.filter((group) => !group.ownerOnly || admin?.role === 'owner');

  return (
    <>
      {/* Phone and tablet: the menu slides in over the page, with a dimmed backdrop that closes it */}
      <div
        onClick={onClose}
        className={`fixed inset-0 z-30 bg-black/30 backdrop-blur-[2px] transition-opacity lg:hidden ${open ? 'opacity-100' : 'pointer-events-none opacity-0'}`}
      />
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-72 flex-col border-r border-gray-200/80 bg-white transition-transform duration-200 lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 ${open ? 'translate-x-0' : '-translate-x-full'}`}
      >
        <div className="flex items-center justify-between px-5 pt-6 pb-5">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#FFD60A] text-lg font-black text-[#173B2B] shadow-sm">K</div>
            <div>
              <p className="text-lg font-extrabold leading-tight tracking-tight">
                <span className="text-[#173B2B]">Krishi</span><span className="text-[#1B7F3A]">Cart</span>
              </p>
              <p className="text-xs font-medium text-gray-500">Shop admin</p>
            </div>
          </div>
          <button onClick={onClose} className="rounded-lg p-2 text-gray-500 hover:bg-gray-100 lg:hidden" aria-label="Close menu">
            <XMarkIcon className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 space-y-6 overflow-y-auto px-3 pb-4">
          {visibleGroups.map((group) => (
            <div key={group.title}>
              <p className="px-3 pb-2 text-[11px] font-semibold uppercase tracking-wider text-gray-400">{group.title}</p>
              <div className="space-y-1">
                {group.items.map((item) => (
                  <NavLink
                    key={item.name}
                    to={item.href}
                    end={item.href === '/'}
                    onClick={onClose}
                    className={({ isActive }) => `sidebar-link group h-auto py-2 ${isActive ? 'active' : ''}`}
                  >
                    {({ isActive }) => (
                      <>
                        <item.icon className="h-5 w-5 shrink-0" />
                        <span className="min-w-0 flex-1">
                          <span className="block leading-5">{item.name}</span>
                          <span className={`block truncate text-xs font-normal ${isActive ? 'text-white/70' : 'text-gray-400'}`}>{item.hint}</span>
                        </span>
                        {item.href === '/orders' && paymentsToCheck > 0 && (
                          <span
                            title={`${paymentsToCheck} UPI payment${paymentsToCheck === 1 ? '' : 's'} to check`}
                            className="rounded-full bg-[#FFD60A] px-2 py-0.5 text-xs font-bold text-[#173B2B]"
                          >
                            {paymentsToCheck}
                          </span>
                        )}
                        {item.href === '/trips' && newTrips > 0 && (
                          <span
                            title={`${newTrips} trip${newTrips === 1 ? '' : 's'} waiting for a driver`}
                            className={`rounded-full px-2 py-0.5 text-xs font-bold ${isActive ? 'bg-white text-[#173B2B]' : 'bg-[#173B2B] text-white'}`}
                          >
                            {newTrips}
                          </span>
                        )}
                      </>
                    )}
                  </NavLink>
                ))}
              </div>
            </div>
          ))}
        </nav>

        <div className="m-3 rounded-2xl bg-gray-50 p-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#173B2B] font-bold text-white">
              {admin?.name?.charAt(0).toUpperCase() || 'A'}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-gray-900">{admin?.name}</p>
              <p className="truncate text-xs text-gray-500">{admin?.email}</p>
            </div>
            <button
              onClick={logout}
              title="Sign out"
              aria-label="Sign out"
              className="rounded-lg p-2 text-gray-500 transition-colors hover:bg-red-50 hover:text-red-600"
            >
              <ArrowRightOnRectangleIcon className="h-5 w-5" />
            </button>
          </div>
        </div>
      </aside>
    </>
  );
}
