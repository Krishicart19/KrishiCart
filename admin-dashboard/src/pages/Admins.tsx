import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { EyeIcon, EyeSlashIcon, SparklesIcon, UserPlusIcon } from '@heroicons/react/24/outline';
import { adminApi } from '../api/adminApi';
import type { Admin } from '../api/adminApi';
import { useAuth } from '../context/useAuth';

// Matches the backend's rule for admin passwords
const PASSWORD_MIN_LENGTH = 12;

// A random password that meets the length rule, avoiding look-alike characters so it can be read out or copied by hand
function generatePassword(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789!@#$%';
  const values = crypto.getRandomValues(new Uint32Array(16));
  return Array.from(values, (value) => chars[value % chars.length]).join('');
}

// Owner-only page for adding admin accounts and seeing who has access to the dashboard
export function Admins() {
  const { admin: currentAdmin } = useAuth();
  const isOwner = currentAdmin?.role === 'owner';
  const [admins, setAdmins] = useState<Admin[]>([]);
  const [loading, setLoading] = useState(true);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [created, setCreated] = useState<{ email: string; password: string } | null>(null);

  useEffect(() => {
    if (!isOwner) return;
    adminApi.getAdmins()
      .then(setAdmins)
      .catch(console.error)
      .finally(() => setLoading(false));
  }, [isOwner]);

  if (!isOwner) {
    return (
      <div className="card text-center py-12">
        <h1 className="text-xl font-bold text-gray-900">Admins</h1>
        <p className="text-gray-500 mt-2">Only the store owner can add or view admin accounts.</p>
      </div>
    );
  }

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    setCreated(null);

    if (password.length < PASSWORD_MIN_LENGTH) {
      setError(`Password must be at least ${PASSWORD_MIN_LENGTH} characters`);
      return;
    }

    setSaving(true);
    try {
      const newAdmin = await adminApi.createAdmin(name.trim(), email.trim(), password);
      setAdmins((current) => [...current, newAdmin]);
      // Shown once so the owner can pass the sign-in details on; the password is never shown again
      setCreated({ email: newAdmin.email, password });
      setName('');
      setEmail('');
      setPassword('');
      setShowPassword(false);
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to create admin');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900">Admins</h1>
        <p className="text-gray-500">Add people who can manage the store from this dashboard</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
        <div className="card lg:col-span-2 h-fit">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">Add an admin</h2>

          {error && <div className="bg-red-50 text-red-600 p-3 rounded-lg text-sm mb-4">{error}</div>}

          {created && (
            <div className="bg-green-50 text-green-800 p-3 rounded-lg text-sm mb-4">
              <p className="font-medium">Admin added. Share these sign-in details with them privately:</p>
              <p className="mt-2">Email: <span className="font-mono">{created.email}</span></p>
              <p>Password: <span className="font-mono break-all">{created.password}</span></p>
              <p className="mt-2 text-xs text-green-700">This password won't be shown again.</p>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Full name *</label>
              <input type="text" value={name} onChange={(e) => setName(e.target.value)} className="input-field" required />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Email *</label>
              <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="input-field" autoComplete="off" required />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Password *</label>
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="input-field pr-10"
                    autoComplete="new-password"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((shown) => !shown)}
                    className="absolute inset-y-0 right-0 px-3 text-gray-400 hover:text-gray-600"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeSlashIcon className="w-5 h-5" /> : <EyeIcon className="w-5 h-5" />}
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => { setPassword(generatePassword()); setShowPassword(true); }}
                  className="btn-secondary flex items-center gap-1 whitespace-nowrap"
                >
                  <SparklesIcon className="w-4 h-4" />
                  Generate
                </button>
              </div>
              <p className="text-xs text-gray-500 mt-1">At least {PASSWORD_MIN_LENGTH} characters.</p>
            </div>

            <button type="submit" disabled={saving} className="btn-primary w-full flex items-center justify-center gap-2 disabled:opacity-50">
              <UserPlusIcon className="w-5 h-5" />
              {saving ? 'Adding...' : 'Add admin'}
            </button>
          </form>
        </div>

        <div className="card lg:col-span-3">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">People with access</h2>
          {loading ? (
            <div className="flex items-center justify-center h-32">
              <div className="w-8 h-8 border-4 border-[#173B2B] border-t-transparent rounded-full animate-spin"></div>
            </div>
          ) : (
            <ul className="divide-y divide-gray-100">
              {admins.map((admin) => (
                <li key={admin.id} className="flex items-center gap-3 py-3">
                  <div className="w-10 h-10 rounded-full bg-[#173B2B] text-white flex items-center justify-center font-bold shrink-0">
                    {admin.name?.charAt(0) || 'A'}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-gray-900 truncate">
                      {admin.name}
                      {admin.id === currentAdmin?.id && <span className="text-gray-400 font-normal"> (you)</span>}
                    </p>
                    <p className="text-xs text-gray-500 truncate">{admin.email}</p>
                  </div>
                  <div className="text-right shrink-0">
                    <span className={`inline-block text-xs font-medium px-2 py-0.5 rounded-full ${admin.role === 'owner' ? 'bg-[#d38525]/15 text-[#a8661a]' : 'bg-gray-100 text-gray-600'}`}>
                      {admin.role === 'owner' ? 'Owner' : 'Admin'}
                    </span>
                    <p className="text-xs text-gray-400 mt-1">Added {new Date(admin.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
