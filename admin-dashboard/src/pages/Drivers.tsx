import { useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { MagnifyingGlassIcon, PhoneIcon, UserPlusIcon } from '@heroicons/react/24/outline';
import { adminApi } from '../api/adminApi';
import type { Driver, VehicleType } from '../api/adminApi';

type Draft = { name: string; mobile: string; vehicleTypeId: string; vehicleNumber: string; notes: string };

const EMPTY_DRAFT: Draft = { name: '', mobile: '', vehicleTypeId: '', vehicleNumber: '', notes: '' };

// The shop's drivers: admin adds them here and later assigns them to deliveries and trips
export function Drivers() {
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [vehicles, setVehicles] = useState<VehicleType[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT);
  // The driver being edited in the form; null when adding a new one
  const [editingId, setEditingId] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [vehicleFilter, setVehicleFilter] = useState('');

  useEffect(() => {
    Promise.all([adminApi.getDrivers(), adminApi.getVehicleTypes()])
      .then(([driverList, vehicleList]) => { setDrivers(driverList); setVehicles(vehicleList); })
      .catch(() => setLoadError('Could not load the drivers. Is the server running?'))
      .finally(() => setLoading(false));
  }, []);

  const shown = useMemo(() => {
    const words = search.trim().toLowerCase();
    return drivers.filter((driver) =>
      (!vehicleFilter || driver.vehicleTypeId === vehicleFilter)
      && (!words || `${driver.name} ${driver.mobile} ${driver.vehicleNumber}`.toLowerCase().includes(words)));
  }, [drivers, search, vehicleFilter]);

  const activeCount = drivers.filter((driver) => driver.isActive).length;

  const resetForm = () => {
    setDraft(EMPTY_DRAFT);
    setEditingId(null);
    setError('');
  };

  const startEdit = (driver: Driver) => {
    setEditingId(driver.id);
    setDraft({ name: driver.name, mobile: driver.mobile, vehicleTypeId: driver.vehicleTypeId, vehicleNumber: driver.vehicleNumber, notes: driver.notes ?? '' });
    setError('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Keeps the list in the server's order: active first, then by name
  const putInList = (saved: Driver) => setDrivers((current) =>
    [...current.filter((driver) => driver.id !== saved.id), saved]
      .sort((a, b) => Number(b.isActive) - Number(a.isActive) || a.name.localeCompare(b.name)));

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      const saved = editingId === null ? await adminApi.createDriver(draft) : await adminApi.updateDriver(editingId, draft);
      putInList(saved);
      resetForm();
    } catch (err: any) {
      setError(err.response?.data?.error || 'Could not save the driver');
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (driver: Driver) => {
    try {
      putInList(await adminApi.updateDriver(driver.id, { isActive: !driver.isActive }));
    } catch (err: any) {
      alert(err.response?.data?.error || 'Could not change the driver');
    }
  };

  const remove = async (driver: Driver) => {
    if (!confirm(`Remove ${driver.name}? To keep them on record, use "Switch off" instead.`)) return;
    try {
      await adminApi.deleteDriver(driver.id);
      setDrivers((current) => current.filter((item) => item.id !== driver.id));
      if (editingId === driver.id) resetForm();
    } catch (err: any) {
      alert(err.response?.data?.error || 'Could not remove the driver');
    }
  };

  const field = (key: keyof Draft) => ({ value: draft[key], onChange: (e: { target: { value: string } }) => setDraft({ ...draft, [key]: e.target.value }) });
  const usableVehicles = vehicles.filter((vehicle) => vehicle.isActive || vehicle.id === draft.vehicleTypeId);

  return (
    <div>
      <div className="mb-6">
        <h1 className="page-title">Drivers</h1>
        <p className="page-subtitle">
          {loading ? 'Your delivery drivers and their vehicles' : `${activeCount} active of ${drivers.length}. You'll assign them to orders and trips.`}
        </p>
      </div>

      {loadError ? (
        <div className="card text-center text-red-600">{loadError}</div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
          <form onSubmit={handleSubmit} className="card lg:col-span-2 h-fit space-y-4">
            <h2 className="text-lg font-semibold text-gray-900">{editingId === null ? 'Add a driver' : 'Edit driver'}</h2>

            {error && <div className="bg-red-50 text-red-600 p-3 rounded-lg text-sm">{error}</div>}

            <label className="block">
              <span className="block text-sm font-medium text-gray-700 mb-1">Full name *</span>
              <input className="input-field" {...field('name')} required />
            </label>
            <label className="block">
              <span className="block text-sm font-medium text-gray-700 mb-1">Mobile number *</span>
              <input className="input-field" type="tel" inputMode="tel" placeholder="10-digit number" {...field('mobile')} required />
              <span className="block text-xs text-gray-500 mt-1">Customers will see this so they can call the driver.</span>
            </label>
            <label className="block">
              <span className="block text-sm font-medium text-gray-700 mb-1">Vehicle *</span>
              <select className="input-field" {...field('vehicleTypeId')} required>
                <option value="" disabled>Choose a vehicle</option>
                {usableVehicles.map((vehicle) => (
                  <option key={vehicle.id} value={vehicle.id}>{vehicle.name}{vehicle.capacity ? ` (${vehicle.capacity})` : ''}</option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="block text-sm font-medium text-gray-700 mb-1">Vehicle number *</span>
              <input className="input-field uppercase placeholder:normal-case" placeholder="e.g. OD 02 AB 1234" {...field('vehicleNumber')} required />
            </label>
            <label className="block">
              <span className="block text-sm font-medium text-gray-700 mb-1">Notes (only admins see these)</span>
              <textarea className="input-field" rows={2} placeholder="e.g. Licence number, area they cover" {...field('notes')} />
            </label>

            <div className="flex gap-2">
              {editingId !== null && <button type="button" className="btn-secondary flex-1" onClick={resetForm}>Cancel</button>}
              <button type="submit" disabled={saving} className="btn-primary flex-1">
                <UserPlusIcon className="w-5 h-5" />
                {saving ? 'Saving...' : editingId === null ? 'Add driver' : 'Save changes'}
              </button>
            </div>
          </form>

          <div className="card lg:col-span-3">
            <div className="flex flex-col sm:flex-row gap-3 mb-4">
              <div className="relative flex-1">
                <MagnifyingGlassIcon className="w-5 h-5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input className="input-field pl-10" placeholder="Search name, mobile or vehicle number" value={search} onChange={(e) => setSearch(e.target.value)} />
              </div>
              <select className="input-field sm:w-48" value={vehicleFilter} onChange={(e) => setVehicleFilter(e.target.value)}>
                <option value="">All vehicles</option>
                {vehicles.map((vehicle) => <option key={vehicle.id} value={vehicle.id}>{vehicle.name}</option>)}
              </select>
            </div>

            {loading ? (
              <div className="flex items-center justify-center h-32">
                <div className="w-8 h-8 border-4 border-[#173B2B] border-t-transparent rounded-full animate-spin"></div>
              </div>
            ) : shown.length === 0 ? (
              <p className="text-center text-gray-500 py-10">
                {drivers.length === 0 ? 'No drivers yet. Add your first driver with the form.' : 'No drivers match.'}
              </p>
            ) : (
              <ul className="divide-y divide-gray-100">
                {shown.map((driver) => (
                  <li key={driver.id} className={`flex flex-wrap items-center gap-3 py-3 ${driver.isActive ? '' : 'opacity-60'}`}>
                    <div className="w-10 h-10 rounded-full bg-[#173B2B] text-white flex items-center justify-center font-bold shrink-0">
                      {driver.name.charAt(0).toUpperCase()}
                    </div>
                    <div className="flex-1 min-w-[10rem]">
                      <p className="text-sm font-medium text-gray-900">
                        {driver.name}
                        {!driver.isActive && <span className="ml-2 text-xs font-semibold text-gray-500 bg-gray-100 rounded-full px-2 py-0.5">Switched off</span>}
                      </p>
                      <p className="text-xs text-gray-500">
                        {driver.vehicleType?.name ?? driver.vehicleTypeId} · <span className="font-mono">{driver.vehicleNumber}</span>
                      </p>
                      <a href={`tel:${driver.mobile}`} className="inline-flex items-center gap-1 text-xs text-[#173B2B] hover:underline">
                        <PhoneIcon className="w-3.5 h-3.5" /> {driver.mobile}
                      </a>
                    </div>
                    <div className="flex gap-2 shrink-0">
                      <button className="btn-secondary h-8 px-3" onClick={() => startEdit(driver)}>Edit</button>
                      <button className="btn-secondary h-8 px-3" onClick={() => toggleActive(driver)}>{driver.isActive ? 'Switch off' : 'Switch on'}</button>
                      <button className="h-8 px-3 rounded-xl text-sm font-semibold text-red-600 hover:bg-red-50" onClick={() => remove(driver)}>Remove</button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
