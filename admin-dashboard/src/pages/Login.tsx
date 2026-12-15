import { useState } from 'react';
import { useNavigate, Navigate } from 'react-router-dom';
import { EyeIcon, EyeSlashIcon, CheckCircleIcon } from '@heroicons/react/24/outline';
import { useAuth } from '../context/useAuth';

const POINTS = ['Check UPI payments and move orders to delivered', 'Update prices, photos and stock', 'Change the ads customers see on the app'];

export function Login() {
  const { login, isAuthenticated, isLoading } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="h-10 w-10 animate-spin rounded-full border-4 border-[#173B2B] border-t-transparent"></div>
      </div>
    );
  }

  if (isAuthenticated) {
    return <Navigate to="/" replace />;
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      await login(email, password);
      navigate('/');
    } catch (err: any) {
      setError(err.response?.data?.error || 'Could not sign in. Check your email and password.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen bg-[#F5F6F3]">
      {/* Brand side, on wide screens only */}
      <div className="relative hidden w-[44%] overflow-hidden bg-[#173B2B] p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div className="absolute -right-24 -top-24 h-80 w-80 rounded-full bg-[#FFD60A]/15" />
        <div className="absolute -bottom-32 -left-20 h-96 w-96 rounded-full bg-white/5" />
        <div className="relative flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#FFD60A] text-xl font-black text-[#173B2B]">K</div>
          <p className="text-xl font-extrabold tracking-tight">Krishi<span className="text-[#FFD60A]">Cart</span></p>
        </div>
        <div className="relative">
          <h2 className="text-4xl font-bold leading-tight tracking-tight">Run your shop<br />from one place.</h2>
          <ul className="mt-8 space-y-4">
            {POINTS.map((point) => (
              <li key={point} className="flex items-center gap-3 text-white/85">
                <CheckCircleIcon className="h-6 w-6 shrink-0 text-[#FFD60A]" />
                {point}
              </li>
            ))}
          </ul>
        </div>
        <p className="relative text-sm text-white/50">Namma Hubli-Dharwad</p>
      </div>

      <div className="flex flex-1 items-center justify-center p-6">
        <div className="w-full max-w-sm">
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#FFD60A] text-xl font-black text-[#173B2B]">K</div>
            <p className="text-xl font-extrabold tracking-tight text-[#173B2B]">Krishi<span className="text-[#1B7F3A]">Cart</span></p>
          </div>

          <h1 className="page-title">Welcome back</h1>
          <p className="page-subtitle">Sign in to manage your shop</p>

          <form onSubmit={handleSubmit} className="mt-8 space-y-5">
            {error && (
              <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                {error}
              </div>
            )}

            <div>
              <label htmlFor="email" className="mb-1.5 block text-sm font-semibold text-gray-700">Email</label>
              <input
                id="email"
                type="email"
                autoComplete="username"
                autoFocus
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="input-field h-11"
                placeholder="you@krishicart.com"
                required
              />
            </div>

            <div>
              <label htmlFor="password" className="mb-1.5 block text-sm font-semibold text-gray-700">Password</label>
              <div className="relative">
                <input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="input-field h-11 pr-11"
                  placeholder="Your password"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-600"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  title={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeSlashIcon className="h-5 w-5" /> : <EyeIcon className="h-5 w-5" />}
                </button>
              </div>
            </div>

            <button type="submit" disabled={loading} className="btn-primary h-11 w-full">
              {loading ? 'Signing in…' : 'Sign in'}
            </button>

            <p className="text-center text-sm text-gray-500">Need an account? Ask the shop owner to add you.</p>
          </form>
        </div>
      </div>
    </div>
  );
}
