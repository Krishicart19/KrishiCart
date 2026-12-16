import { useEffect, useState } from 'react';
import { BuildingStorefrontIcon, MapPinIcon, PlusIcon, TrashIcon } from '@heroicons/react/24/outline';
import { adminApi } from '../api/adminApi';
import type { Place } from '../api/adminApi';
import { MapLink, PlaceFinder } from '../components/PlaceFinder';

type Draft = { id: number | null; name: string; address: string; lat: number | null; lng: number | null; isShop: boolean };

const EMPTY: Draft = { id: null, name: '', address: '', lat: null, lng: null, isShop: false };

function PlaceForm({ draft, onCancel, onSaved }: { draft: Draft; onCancel: () => void; onSaved: () => void }) {
  const [form, setForm] = useState(draft);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const save = async () => {
    if (form.lat === null || form.lng === null) {
      setError('Set the place on the map first');
      return;
    }
    setSaving(true);
    setError('');
    const body = { name: form.name, address: form.address || null, lat: form.lat, lng: form.lng, isShop: form.isShop };
    try {
      if (form.id) await adminApi.updatePlace(form.id, body);
      else await adminApi.createPlace(body);
      onSaved();
    } catch (err: any) {
      setError(err.response?.data?.error || 'Could not save');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="card space-y-4 p-5">
      <h2 className="text-base font-bold text-gray-900">{form.id ? `Edit ${draft.name}` : 'Add a place'}</h2>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <div>
          <label className="mb-1 block text-xs font-medium text-gray-600">Name</label>
          <input className="input-field" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} placeholder="e.g. KrishiCart shop, Cement godown" maxLength={100} />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-gray-600">Address (shown to drivers)</label>
          <input className="input-field" value={form.address} onChange={(event) => setForm({ ...form, address: event.target.value })} placeholder="Street, area, town" maxLength={500} />
        </div>
      </div>
      <div>
        <label className="mb-1 block text-xs font-medium text-gray-600">On the map</label>
        {form.lat !== null && form.lng !== null ? (
          <div className="flex flex-wrap items-center gap-3 rounded-xl bg-green-50 px-3 py-2 text-sm text-green-800">
            <MapPinIcon className="h-5 w-5" />
            <span>Set at {form.lat.toFixed(5)}, {form.lng.toFixed(5)}</span>
            <MapLink lat={form.lat} lng={form.lng}>Check on Google Maps</MapLink>
            <button type="button" className="text-xs font-semibold text-gray-600 hover:underline" onClick={() => setForm({ ...form, lat: null, lng: null })}>Change</button>
          </div>
        ) : (
          <PlaceFinder onPick={(place) => setForm((current) => ({ ...current, lat: place.lat, lng: place.lng, address: current.address || place.address, name: current.name || (place.address ? place.name : '') }))} />
        )}
      </div>
      <label className="flex items-center gap-2 text-sm text-gray-800">
        <input type="checkbox" checked={form.isShop} onChange={(event) => setForm({ ...form, isShop: event.target.checked })} />
        This is the shop: delivery charges are worked out from here, and shop orders start here
      </label>
      {error && <div className="rounded-lg bg-red-50 p-3 text-sm text-red-600">{error}</div>}
      <div className="flex justify-end gap-2">
        <button className="btn-secondary" onClick={onCancel} disabled={saving}>Cancel</button>
        <button className="btn-primary" onClick={save} disabled={saving || !form.name.trim()}>{saving ? 'Saving…' : 'Save place'}</button>
      </div>
    </div>
  );
}

// The shop and the other places goods are picked up from (godowns, suppliers), each pinned on the map
export function Places() {
  const [places, setPlaces] = useState<Place[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [editing, setEditing] = useState<Draft | null>(null);

  const fetchPlaces = () => adminApi.getPlaces()
    .then((list) => { setPlaces(list); setLoadError(''); })
    .catch(() => setLoadError('Could not load the places. Is the server running?'))
    .finally(() => setLoading(false));
  const load = () => {
    setLoading(true);
    fetchPlaces();
  };
  useEffect(() => { fetchPlaces(); }, []);

  const remove = async (place: Place) => {
    if (!confirm(`Remove ${place.name}? Routes already planned keep their stops.`)) return;
    await adminApi.deletePlace(place.id);
    load();
  };

  const shop = places.find((place) => place.isShop);

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="page-title">Places</h1>
          <p className="page-subtitle">The shop and the godowns or suppliers goods are picked up from. Add them to a route in one tap.</p>
        </div>
        {!editing && (
          <button className="btn-primary" onClick={() => setEditing({ ...EMPTY, isShop: !shop, name: shop ? '' : 'KrishiCart shop' })}>
            <PlusIcon className="h-4 w-4" /> Add a place
          </button>
        )}
      </div>

      {!loading && !shop && !editing && (
        <div className="card mb-4 border-l-4 border-[#FFD60A] p-4 text-sm text-gray-800">
          <p className="font-semibold">Set the shop on the map</p>
          <p className="text-gray-600">Until then, delivery charges can't go by distance: bigger vehicles charge their base fare, as before.</p>
        </div>
      )}

      {editing && <div className="mb-4"><PlaceForm draft={editing} onCancel={() => setEditing(null)} onSaved={() => { setEditing(null); load(); }} /></div>}

      {loading && places.length === 0 ? (
        <div className="flex h-32 items-center justify-center"><div className="h-8 w-8 animate-spin rounded-full border-4 border-[#173B2B] border-t-transparent"></div></div>
      ) : loadError ? (
        <div className="card text-center text-red-600">{loadError}</div>
      ) : places.length === 0 ? (
        <div className="card py-12 text-center text-gray-500">No places yet.</div>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {places.map((place) => (
            <div key={place.id} className="card flex items-start gap-3 p-4">
              <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${place.isShop ? 'bg-[#FFD60A] text-[#173B2B]' : 'bg-gray-100 text-gray-600'}`}>
                {place.isShop ? <BuildingStorefrontIcon className="h-5 w-5" /> : <MapPinIcon className="h-5 w-5" />}
              </div>
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-gray-900">
                  {place.name} {place.isShop && <span className="ml-1 rounded-full bg-[#173B2B] px-2 py-0.5 text-xs font-semibold text-white">Shop</span>}
                </p>
                {place.address && <p className="text-sm text-gray-600">{place.address}</p>}
                <MapLink lat={place.lat} lng={place.lng} />
              </div>
              <div className="flex gap-1">
                <button className="rounded-lg px-2 py-1 text-sm font-semibold text-[#173B2B] hover:bg-gray-100" onClick={() => setEditing({ id: place.id, name: place.name, address: place.address ?? '', lat: place.lat, lng: place.lng, isShop: place.isShop })}>Edit</button>
                <button className="rounded-lg p-1.5 text-red-600 hover:bg-red-50" onClick={() => remove(place)} aria-label={`Remove ${place.name}`}><TrashIcon className="h-4 w-4" /></button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
