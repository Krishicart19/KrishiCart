import { useEffect, useState } from 'react';
import { Outlet, Navigate, useLocation } from 'react-router-dom';
import { Bars3Icon } from '@heroicons/react/24/outline';
import { useAuth } from '../context/useAuth';
import { adminApi, awaitingPayment, TRIPS_CHANGED } from '../api/adminApi';
import { Sidebar } from './Sidebar';

export function Layout() {
  const { isAuthenticated, isLoading } = useAuth();
  const location = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  // UPI orders whose money isn't confirmed yet (same rule as the Orders page); shown on the Orders menu item
  const [paymentsToCheck, setPaymentsToCheck] = useState(0);
  // NammaGadi bookings still waiting for a driver; shown on the Trips menu item
  const [newTrips, setNewTrips] = useState(0);

  // Refreshed on every page change, so checking a payment on Orders updates the count soon after
  useEffect(() => {
    if (!isAuthenticated) return;
    adminApi.getOrders().then((orders) => setPaymentsToCheck(orders.filter(awaitingPayment).length)).catch(() => {});
    adminApi.getNewTripCount().then(setNewTrips).catch(() => {});
  }, [isAuthenticated, location.pathname]);

  // The Trips page announces changes, so the new-trips badge updates without leaving the page
  useEffect(() => {
    if (!isAuthenticated) return;
    const recount = () => { adminApi.getNewTripCount().then(setNewTrips).catch(() => {}); };
    window.addEventListener(TRIPS_CHANGED, recount);
    return () => window.removeEventListener(TRIPS_CHANGED, recount);
  }, [isAuthenticated]);

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="text-center">
          <div className="mx-auto h-10 w-10 animate-spin rounded-full border-4 border-[#173B2B] border-t-transparent"></div>
          <p className="mt-4 text-sm text-gray-500">Loading…</p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  return (
    <div className="flex min-h-screen">
      <Sidebar open={menuOpen} onClose={() => setMenuOpen(false)} paymentsToCheck={paymentsToCheck} newTrips={newTrips} />
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Phone and tablet only: a top bar with the menu button */}
        <header className="sticky top-0 z-20 flex items-center gap-3 border-b border-gray-200/80 bg-white/90 px-4 py-3 backdrop-blur lg:hidden">
          <button onClick={() => setMenuOpen(true)} className="rounded-lg p-2 text-gray-700 hover:bg-gray-100" aria-label="Open menu">
            <Bars3Icon className="h-6 w-6" />
          </button>
          <p className="text-base font-extrabold tracking-tight">
            <span className="text-[#173B2B]">Krishi</span><span className="text-[#1B7F3A]">Cart</span>
            <span className="ml-2 text-sm font-medium text-gray-400">admin</span>
          </p>
          <span className="ml-auto flex gap-1.5">
            {paymentsToCheck > 0 && (
              <span className="rounded-full bg-[#FFD60A] px-2.5 py-1 text-xs font-bold text-[#173B2B]">{paymentsToCheck} to check</span>
            )}
            {newTrips > 0 && (
              <span className="rounded-full bg-[#173B2B] px-2.5 py-1 text-xs font-bold text-white">{newTrips} new trip{newTrips === 1 ? '' : 's'}</span>
            )}
          </span>
        </header>
        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-10 lg:py-10">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
