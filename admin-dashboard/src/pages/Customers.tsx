import { useState } from 'react';
import type { FormEvent } from 'react';
import { KeyIcon, MagnifyingGlassIcon } from '@heroicons/react/24/outline';
import { adminApi } from '../api/adminApi';
import type { Customer } from '../api/adminApi';
import { useAuth } from '../context/useAuth';

const formatDate = (date: string) => new Date(date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });

// Owner-only page: find a customer who forgot their password and give them a new one
export function Customers() {
  const { admin } = useAuth();
  const [mobile, setMobile] = useState('');
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  if (admin?.role !== 'owner') {
    return (
      <div className="card text-center py-12">
        <h1 className="text-xl font-bold text-gray-900">Customers</h1>
        <p className="text-gray-500 mt-2">Only the store owner can reset customer passwords.</p>
      </div>
    );
  }

  const handleSearch = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    setCustomer(null);
    setNewPassword('');
    setBusy(true);
    try {
      setCustomer(await adminApi.findCustomer(mobile));
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to find the customer');
    } finally {
      setBusy(false);
    }
  };

  const handleReset = async () => {
    if (!customer) return;
    if (!window.confirm(`Reset the password for ${customer.fullName} (${customer.mobileNumber})? Their old password stops working and they are signed out on every phone.`)) return;
    setError('');
    setNewPassword('');
    setBusy(true);
    try {
      setNewPassword(await adminApi.resetCustomerPassword(customer.id));
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to reset the password');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-2xl">
      <div className="mb-6">
        <h1 className="page-title">Customers</h1>
        <p className="page-subtitle">Give a new password to a customer who forgot theirs</p>
      </div>

      <form onSubmit={handleSearch} className="card mb-6">
        <label htmlFor="customer-mobile" className="block text-sm font-medium text-gray-700 mb-1">Customer's mobile number</label>
        <div className="flex gap-2">
          <input
            id="customer-mobile"
            type="tel"
            inputMode="numeric"
            value={mobile}
            onChange={(e) => setMobile(e.target.value.replace(/\D/g, '').slice(0, 10))}
            className="input-field"
            placeholder="10-digit number"
            autoComplete="off"
            disabled={busy}
            required
          />
          <button type="submit" disabled={busy || mobile.length !== 10} className="btn-primary flex items-center gap-2 disabled:opacity-50">
            <MagnifyingGlassIcon className="w-5 h-5" />
            Find
          </button>
        </div>
      </form>

      {error && <div role="alert" className="bg-red-50 text-red-600 p-3 rounded-lg text-sm mb-6">{error}</div>}

      {customer && (
        <div className="card">
          <h2 className="text-lg font-semibold text-gray-900">{customer.fullName}</h2>
          <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
            <dt className="text-gray-500">Mobile</dt>
            <dd className="text-gray-900">{customer.mobileNumber}</dd>
            <dt className="text-gray-500">Address</dt>
            <dd className="text-gray-900 break-words">{customer.address}, {customer.pinCode}</dd>
            <dt className="text-gray-500">Joined</dt>
            <dd className="text-gray-900">{formatDate(customer.createdAt)}</dd>
            <dt className="text-gray-500">Orders</dt>
            <dd className="text-gray-900">
              {customer.lastOrder
                ? `${customer.orderCount} (last: #${customer.lastOrder.id}, ₹${customer.lastOrder.totalAmount} on ${formatDate(customer.lastOrder.createdAt)})`
                : 'None yet'}
            </dd>
          </dl>

          {newPassword ? (
            <div role="status" className="bg-green-50 text-green-800 p-4 rounded-lg text-sm mt-5">
              <p className="font-medium">New password. Tell it only to the customer:</p>
              <p className="mt-2 font-mono text-2xl tracking-wider select-all">{newPassword}</p>
              <p className="mt-2 text-xs text-green-700">It won't be shown again. Ask them to change it in the app: Profile, then Change password.</p>
            </div>
          ) : (
            <>
              <p className="bg-amber-50 text-amber-800 p-3 rounded-lg text-sm mt-5">
                First make sure it is really them: call back on {customer.mobileNumber}, and ask for their address or last order. Don't read these details out to them.
              </p>
              <button onClick={handleReset} disabled={busy} className="btn-primary mt-4 flex items-center gap-2 disabled:opacity-50">
                <KeyIcon className="w-5 h-5" />
                {busy ? 'Resetting...' : 'Reset password'}
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
