import { useEffect, useMemo, useState } from 'react';
import { ArrowPathIcon, MapIcon, PhoneIcon } from '@heroicons/react/24/outline';
import { RoutePanel } from '../components/RoutePanel';
import { adminApi, TRIPS_CHANGED } from '../api/adminApi';
import type { Driver, Trip, TripChanges, TripStatus } from '../api/adminApi';

const STATUS: Record<TripStatus, { label: string; className: string }> = {
  booked: { label: 'New: needs a driver', className: 'bg-[#FFD60A] text-[#173B2B]' },
  assigned: { label: 'Driver assigned', className: 'bg-blue-50 text-blue-700' },
  picked_up: { label: 'On the way', className: 'bg-amber-50 text-amber-800' },
  delivered: { label: 'Delivered', className: 'bg-green-50 text-green-700' },
  cancelled: { label: 'Cancelled', className: 'bg-gray-100 text-gray-500' },
};

const SLOTS: Record<string, string> = { morning: '8 AM – 12 PM', afternoon: '12 PM – 4 PM', evening: '4 PM – 8 PM' };

type Filter = 'new' | 'active' | 'done' | 'all';
const FILTERS: { key: Filter; label: string; match: (trip: Trip) => boolean }[] = [
  { key: 'new', label: 'New', match: (trip) => trip.status === 'booked' },
  { key: 'active', label: 'On the go', match: (trip) => trip.status === 'assigned' || trip.status === 'picked_up' },
  { key: 'done', label: 'Finished', match: (trip) => trip.status === 'delivered' || trip.status === 'cancelled' },
  { key: 'all', label: 'All', match: () => true },
];

function whenText(trip: Trip): string {
  if (!trip.pickupDate) return 'As soon as possible';
  const [year, month, day] = trip.pickupDate.split('-').map(Number);
  const date = new Date(year, month - 1, day).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
  return `${date}, ${SLOTS[trip.pickupSlot ?? ''] ?? ''}`;
}

const rupees = (amount: number) => `₹${Number(amount).toLocaleString('en-IN')}`;

function TripCard({ trip, drivers, onSaved }: { trip: Trip; drivers: Driver[]; onSaved: (trip: Trip) => void }) {
  const [driverId, setDriverId] = useState(trip.driverId ? String(trip.driverId) : '');
  const [finalFare, setFinalFare] = useState(trip.finalFare !== null ? String(trip.finalFare) : '');
  const [note, setNote] = useState(trip.adminNote ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [routeOpen, setRouteOpen] = useState(false);
  const finished = trip.status === 'delivered' || trip.status === 'cancelled';
  const canChangeDriver = trip.status === 'booked' || trip.status === 'assigned';

  // Drivers with the booked vehicle first; switched-off drivers can't be chosen
  const choices = useMemo(() => drivers
    .filter((driver) => driver.isActive || driver.id === trip.driverId)
    .sort((a, b) => Number(b.vehicleTypeId === trip.vehicleTypeId) - Number(a.vehicleTypeId === trip.vehicleTypeId) || a.name.localeCompare(b.name)), [drivers, trip]);

  const save = async (changes: TripChanges, confirmText?: string) => {
    if (confirmText && !confirm(confirmText)) return;
    setSaving(true);
    setError('');
    try {
      onSaved(await adminApi.updateTrip(trip.id, changes));
      window.dispatchEvent(new Event(TRIPS_CHANGED));
    } catch (err: any) {
      setError(err.response?.data?.error || 'Could not save');
    } finally {
      setSaving(false);
    }
  };

  const fareChanged = finalFare !== (trip.finalFare !== null ? String(trip.finalFare) : '');
  const noteChanged = note !== (trip.adminNote ?? '');

  return (
    <div className={`card p-5 ${finished ? 'opacity-75' : ''}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-base font-bold text-gray-900">
            Trip #{trip.id} · {trip.vehicleName}
          </p>
          <p className="text-xs text-gray-500">
            Booked {new Date(trip.createdAt).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}
            {' · '}Pickup: <span className="font-semibold text-gray-700">{whenText(trip)}</span>
          </p>
        </div>
        <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${STATUS[trip.status].className}`}>
          {trip.status === 'cancelled' && trip.cancelledBy ? `Cancelled by ${trip.cancelledBy === 'shop' ? 'shop' : 'customer'}` : STATUS[trip.status].label}
        </span>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="space-y-2 text-sm">
          <div className="flex gap-2">
            <span className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full bg-[#173B2B]" />
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-gray-400">Pickup</p>
              <p className="text-gray-900">{trip.pickupAddress}</p>
              <a href={`tel:${trip.userMobile}`} className="inline-flex items-center gap-1 text-xs text-[#173B2B] hover:underline">
                <PhoneIcon className="h-3.5 w-3.5" /> {trip.userName}, {trip.userMobile}
              </a>
            </div>
          </div>
          <div className="flex gap-2">
            <span className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full bg-red-600" />
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-gray-400">Drop</p>
              <p className="text-gray-900">{trip.dropAddress}</p>
              {(trip.dropContactName || trip.dropContactMobile) && (
                <a href={trip.dropContactMobile ? `tel:${trip.dropContactMobile}` : undefined} className="inline-flex items-center gap-1 text-xs text-[#173B2B] hover:underline">
                  <PhoneIcon className="h-3.5 w-3.5" /> {[trip.dropContactName, trip.dropContactMobile].filter(Boolean).join(', ')}
                </a>
              )}
            </div>
          </div>
        </div>

        <div className="rounded-xl bg-gray-50 p-3 text-sm">
          <p className="text-gray-900"><span className="text-gray-500">Goods:</span> {trip.goodsDescription}</p>
          <p className="text-gray-900">
            <span className="text-gray-500">Weight:</span> {trip.approxWeightKg ? `about ${trip.approxWeightKg} kg` : 'not given'}
            {trip.loadingHelp && <span className="ml-2 rounded-full bg-[#FFD60A] px-2 py-0.5 text-xs font-semibold text-[#173B2B]">Wants loading help</span>}
          </p>
          <p className="text-gray-900">
            <span className="text-gray-500">Distance:</span> {trip.distanceKm} km{' '}
            <span className="text-xs text-gray-500">({trip.distanceSource === 'road' ? 'road map' : trip.distanceSource === 'straight' ? 'estimate from the map' : "customer's guess"})</span>
            {trip.routeKm !== null && <> · planned route {Number(trip.routeKm.toFixed(1))} km</>}
          </p>
          <p className="text-gray-900">
            <span className="text-gray-500">Estimated fare:</span> {rupees(trip.estimatedFare)}
            {trip.finalFare !== null && <> · <span className="font-semibold">final {rupees(trip.finalFare)}</span></>}
          </p>
        </div>
      </div>

      {error && <div className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-600">{error}</div>}

      {!finished && (
        <div className="mt-4 grid grid-cols-1 gap-3 border-t border-gray-100 pt-4 lg:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-gray-600">Driver</label>
            <div className="flex gap-2">
              <select className="input-field" value={driverId} onChange={(e) => setDriverId(e.target.value)} disabled={!canChangeDriver || saving}>
                <option value="">Choose a driver</option>
                {choices.map((driver) => (
                  <option key={driver.id} value={driver.id}>
                    {driver.name} · {driver.vehicleType?.name ?? driver.vehicleTypeId}{driver.vehicleTypeId === trip.vehicleTypeId ? ' ✓' : ''}
                  </option>
                ))}
              </select>
              {canChangeDriver && (
                <button className="btn-primary shrink-0" disabled={!driverId || saving || Number(driverId) === trip.driverId} onClick={() => save({ driverId: Number(driverId) })}>
                  {trip.driverId ? 'Change' : 'Assign'}
                </button>
              )}
            </div>
            {choices.length === 0 && <p className="mt-1 text-xs text-gray-500">No active drivers. Add one on the Drivers page.</p>}
            {trip.driver && (
              <p className="mt-1 text-xs text-gray-500">
                Now: {trip.driver.name}, <a className="text-[#173B2B] hover:underline" href={`tel:${trip.driver.mobile}`}>{trip.driver.mobile}</a>, {trip.driver.vehicleNumber}
              </p>
            )}
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-gray-600">Final fare (₹), if different</label>
            <input className="input-field" type="number" min="0" inputMode="numeric" placeholder={String(trip.estimatedFare)} value={finalFare} onChange={(e) => setFinalFare(e.target.value)} />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-gray-600">Note for the customer</label>
            <input className="input-field" placeholder="e.g. Fare includes loading help" value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} />
          </div>
        </div>
      )}

      {finished && (trip.driver || trip.adminNote) && (
        <p className="mt-3 text-xs text-gray-500">
          {trip.driver && <>Driver: {trip.driver.name}, {trip.driver.vehicleNumber}. </>}
          {trip.adminNote && <>Note: {trip.adminNote}</>}
        </p>
      )}

      {routeOpen && (
        <RoutePanel
          kind="trip"
          id={trip.id}
          onClose={() => setRouteOpen(false)}
          onFareSuggested={async (fare) => {
            onSaved(await adminApi.updateTrip(trip.id, { finalFare: fare }));
            setFinalFare(String(fare));
          }}
        />
      )}

      {!finished && (
        <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
          <button className="btn-secondary mr-auto" onClick={() => setRouteOpen(true)}>
            <MapIcon className="h-4 w-4" /> Route & checklist
          </button>
          <button
            className="h-10 rounded-xl px-3 text-sm font-semibold text-red-600 hover:bg-red-50"
            disabled={saving}
            onClick={() => save({ status: 'cancelled' }, `Cancel trip #${trip.id}? The customer will see it was cancelled by the shop.`)}
          >
            Cancel trip
          </button>
          {(fareChanged || noteChanged) && (
            <button
              className="btn-secondary"
              disabled={saving}
              onClick={() => save({ ...(fareChanged ? { finalFare: finalFare === '' ? null : Number(finalFare) } : {}), ...(noteChanged ? { adminNote: note } : {}) })}
            >
              Save fare & note
            </button>
          )}
          {trip.status === 'assigned' && <button className="btn-primary" disabled={saving} onClick={() => save({ status: 'picked_up' })}>Mark picked up</button>}
          {trip.status === 'picked_up' && <button className="btn-primary" disabled={saving} onClick={() => save({ status: 'delivered' })}>Mark delivered</button>}
        </div>
      )}
    </div>
  );
}

// NammaGadi bookings: assign a driver, then move each trip along until it is delivered
export function Trips() {
  const [trips, setTrips] = useState<Trip[]>([]);
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [filter, setFilter] = useState<Filter>('new');

  const load = () => {
    setLoading(true);
    Promise.all([adminApi.getTrips(), adminApi.getDrivers()])
      .then(([tripList, driverList]) => { setTrips(tripList); setDrivers(driverList); setLoadError(''); window.dispatchEvent(new Event(TRIPS_CHANGED)); })
      .catch(() => setLoadError('Could not load the trips. Is the server running?'))
      .finally(() => setLoading(false));
  };

  useEffect(load, []);

  // Opens on "New" while there are new bookings, otherwise on what is on the go
  useEffect(() => {
    if (!loading && !trips.some(FILTERS[0].match)) setFilter((current) => (current === 'new' ? 'active' : current));
    // Only once, after the first load
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading]);

  const active = FILTERS.find((item) => item.key === filter)!;
  const shown = trips.filter(active.match);

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="page-title">Trips</h1>
          <p className="page-subtitle">NammaGadi bookings. Call the customer, assign a driver, then mark each step.</p>
        </div>
        <button className="btn-secondary" onClick={load} disabled={loading}>
          <ArrowPathIcon className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} /> Refresh
        </button>
      </div>

      <div className="mb-5 flex flex-wrap gap-2">
        {FILTERS.map((item) => {
          const count = trips.filter(item.match).length;
          return (
            <button
              key={item.key}
              onClick={() => setFilter(item.key)}
              className={`inline-flex h-9 items-center gap-2 rounded-full px-4 text-sm font-semibold transition ${filter === item.key ? 'bg-[#173B2B] text-white' : 'bg-white text-gray-700 border border-gray-200 hover:bg-gray-50'}`}
            >
              {item.label}
              <span className={`rounded-full px-1.5 text-xs ${filter === item.key ? 'bg-[#FFD60A] text-[#173B2B]' : 'bg-gray-100 text-gray-500'}`}>{count}</span>
            </button>
          );
        })}
      </div>

      {loading && trips.length === 0 ? (
        <div className="flex h-32 items-center justify-center">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-[#173B2B] border-t-transparent"></div>
        </div>
      ) : loadError ? (
        <div className="card text-center text-red-600">{loadError}</div>
      ) : shown.length === 0 ? (
        <div className="card py-12 text-center text-gray-500">
          {trips.length === 0 ? 'No bookings yet. They appear here when customers book on NammaGadi in the app.' : `No ${active.label.toLowerCase()} trips.`}
        </div>
      ) : (
        <div className="space-y-4">
          {shown.map((trip) => (
            <TripCard key={`${trip.id}-${trip.status}-${trip.driverId}`} trip={trip} drivers={drivers} onSaved={(saved) => setTrips((current) => current.map((item) => (item.id === saved.id ? saved : item)))} />
          ))}
        </div>
      )}
    </div>
  );
}
