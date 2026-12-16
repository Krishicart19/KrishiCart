import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { CheckIcon, PlusIcon } from '@heroicons/react/24/outline';
import { adminApi, fareFor } from '../api/adminApi';
import type { VehicleType } from '../api/adminApi';

// Distances the example fares are worked out for, so the owner can see what customers would pay
const EXAMPLE_KM = [3, 5, 10, 20];

type Draft = { name: string; capacity: string; maxWeightKg: string; baseFare: string; baseKm: string; perKmRate: string };

const toDraft = (vehicle: VehicleType): Draft => ({
  name: vehicle.name,
  capacity: vehicle.capacity ?? '',
  maxWeightKg: String(vehicle.maxWeightKg),
  baseFare: String(vehicle.baseFare),
  baseKm: String(vehicle.baseKm),
  perKmRate: String(vehicle.perKmRate),
});

const EMPTY_DRAFT: Draft = { name: '', capacity: '', maxWeightKg: '', baseFare: '', baseKm: '3', perKmRate: '' };

// Rates as numbers, or null while any of them is not a valid number yet
function ratesOf(draft: Draft) {
  const baseFare = Number(draft.baseFare);
  const baseKm = Number(draft.baseKm);
  const perKmRate = Number(draft.perKmRate);
  const valid = [draft.baseFare, draft.baseKm, draft.perKmRate].every((value) => value.trim() !== '')
    && [baseFare, baseKm, perKmRate].every((value) => Number.isFinite(value) && value >= 0);
  return valid ? { baseFare, baseKm, perKmRate } : null;
}

function toPayload(draft: Draft): Partial<VehicleType> {
  return {
    name: draft.name,
    capacity: draft.capacity,
    maxWeightKg: Number(draft.maxWeightKg || 0),
    baseFare: Number(draft.baseFare),
    baseKm: Number(draft.baseKm),
    perKmRate: Number(draft.perKmRate),
  };
}

function RateFields({ draft, onChange }: { draft: Draft; onChange: (draft: Draft) => void }) {
  const field = (key: keyof Draft) => ({ value: draft[key], onChange: (e: { target: { value: string } }) => onChange({ ...draft, [key]: e.target.value }) });
  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
      <label className="col-span-2 sm:col-span-1 block">
        <span className="block text-xs font-medium text-gray-600 mb-1">Name</span>
        <input className="input-field" {...field('name')} required />
      </label>
      <label className="col-span-2 block">
        <span className="block text-xs font-medium text-gray-600 mb-1">What it carries (shown to customers)</span>
        <input className="input-field" placeholder="e.g. Up to 750 kg: cement, pipes" {...field('capacity')} />
      </label>
      <label className="block">
        <span className="block text-xs font-medium text-gray-600 mb-1">Base fare (₹)</span>
        <input className="input-field" type="number" min="0" step="1" inputMode="numeric" {...field('baseFare')} required />
      </label>
      <label className="block">
        <span className="block text-xs font-medium text-gray-600 mb-1">Km included in base</span>
        <input className="input-field" type="number" min="0" step="0.5" inputMode="decimal" {...field('baseKm')} required />
      </label>
      <label className="block">
        <span className="block text-xs font-medium text-gray-600 mb-1">₹ per km after that</span>
        <input className="input-field" type="number" min="0" step="1" inputMode="numeric" {...field('perKmRate')} required />
      </label>
      <label className="block">
        <span className="block text-xs font-medium text-gray-600 mb-1">Max weight (kg)</span>
        <input className="input-field" type="number" min="0" step="1" inputMode="numeric" {...field('maxWeightKg')} />
      </label>
    </div>
  );
}

function ExampleFares({ draft }: { draft: Draft }) {
  const rates = ratesOf(draft);
  return (
    <div className="flex flex-wrap gap-2 mt-4">
      {EXAMPLE_KM.map((km) => (
        <span key={km} className="text-xs rounded-lg bg-gray-50 border border-gray-200 px-2.5 py-1.5 text-gray-600">
          {km} km: <span className="font-semibold text-gray-900">{rates ? `₹${fareFor(rates, km)}` : '–'}</span>
        </span>
      ))}
    </div>
  );
}

function VehicleCard({ vehicle, onSaved }: { vehicle: VehicleType; onSaved: (vehicle: VehicleType) => void }) {
  const [draft, setDraft] = useState<Draft>(() => toDraft(vehicle));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [justSaved, setJustSaved] = useState(false);
  const changed = JSON.stringify(draft) !== JSON.stringify(toDraft(vehicle));

  const save = async (changes: Partial<VehicleType>) => {
    setSaving(true);
    setError('');
    try {
      const saved = await adminApi.updateVehicleType(vehicle.id, changes);
      onSaved(saved);
      setDraft(toDraft(saved));
      setJustSaved(true);
      window.setTimeout(() => setJustSaved(false), 2000);
    } catch (err: any) {
      setError(err.response?.data?.error || 'Could not save');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      className={`card ${vehicle.isActive ? '' : 'opacity-70'}`}
      onSubmit={(event: FormEvent) => { event.preventDefault(); save(toPayload(draft)); }}
    >
      <div className="flex items-center justify-between gap-3 mb-4">
        <h2 className="text-lg font-semibold text-gray-900">{vehicle.name}</h2>
        <span className={`px-2.5 py-1 rounded-full text-xs font-semibold ${vehicle.isActive ? 'bg-green-50 text-green-700' : 'bg-gray-100 text-gray-500'}`}>
          {vehicle.isActive ? 'In use' : 'Switched off'}
        </span>
      </div>

      <RateFields draft={draft} onChange={setDraft} />
      <ExampleFares draft={draft} />

      {error && <div className="bg-red-50 text-red-600 p-3 rounded-lg text-sm mt-4">{error}</div>}

      <div className="flex flex-wrap items-center justify-between gap-2 mt-5">
        <button type="button" className="btn-secondary" disabled={saving} onClick={() => save({ isActive: !vehicle.isActive })}>
          {vehicle.isActive ? 'Switch off' : 'Switch on'}
        </button>
        <div className="flex items-center gap-2">
          {changed && <button type="button" className="btn-secondary" onClick={() => setDraft(toDraft(vehicle))}>Undo</button>}
          <button type="submit" className="btn-primary" disabled={saving || !changed || !ratesOf(draft)}>
            {justSaved ? <><CheckIcon className="w-4 h-4" /> Saved</> : saving ? 'Saving...' : 'Save'}
          </button>
        </div>
      </div>
    </form>
  );
}

// Fares by vehicle: what the app will charge for a delivery or a booked trip
export function VehicleRates() {
  const [vehicles, setVehicles] = useState<VehicleType[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [adding, setAdding] = useState(false);
  const [newDraft, setNewDraft] = useState<Draft>(EMPTY_DRAFT);
  const [addError, setAddError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    adminApi.getVehicleTypes()
      .then(setVehicles)
      .catch(() => setLoadError('Could not load the vehicle rates. Is the server running?'))
      .finally(() => setLoading(false));
  }, []);

  const replace = (saved: VehicleType) => setVehicles((current) => current.map((item) => (item.id === saved.id ? saved : item)));

  const addVehicle = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setAddError('');
    try {
      const created = await adminApi.createVehicleType(toPayload(newDraft));
      setVehicles((current) => [...current, created]);
      setNewDraft(EMPTY_DRAFT);
      setAdding(false);
    } catch (err: any) {
      setAddError(err.response?.data?.error || 'Could not add the vehicle');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3 mb-6">
        <div>
          <h1 className="page-title">Vehicle rates</h1>
          <p className="page-subtitle">
            Fare = base fare for the first few km, then a rate for every started km after that.
          </p>
        </div>
        {!adding && (
          <button className="btn-primary" onClick={() => setAdding(true)}>
            <PlusIcon className="w-4 h-4" /> Add vehicle
          </button>
        )}
      </div>

      <div className="rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-sm p-3 mb-6">
        The starting rates are only placeholders. Please set your real rates before customers can book.
      </div>

      {adding && (
        <form className="card mb-6" onSubmit={addVehicle}>
          <h2 className="text-lg font-semibold text-gray-900 mb-4">New vehicle</h2>
          <RateFields draft={newDraft} onChange={setNewDraft} />
          <ExampleFares draft={newDraft} />
          {addError && <div className="bg-red-50 text-red-600 p-3 rounded-lg text-sm mt-4">{addError}</div>}
          <div className="flex justify-end gap-2 mt-5">
            <button type="button" className="btn-secondary" onClick={() => { setAdding(false); setNewDraft(EMPTY_DRAFT); setAddError(''); }}>Cancel</button>
            <button type="submit" className="btn-primary" disabled={saving || !newDraft.name.trim() || !ratesOf(newDraft)}>
              {saving ? 'Adding...' : 'Add vehicle'}
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <div className="flex items-center justify-center h-32">
          <div className="w-8 h-8 border-4 border-[#173B2B] border-t-transparent rounded-full animate-spin"></div>
        </div>
      ) : loadError ? (
        <div className="card text-center text-red-600">{loadError}</div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
          {vehicles.map((vehicle) => <VehicleCard key={vehicle.id} vehicle={vehicle} onSaved={replace} />)}
        </div>
      )}
    </div>
  );
}
