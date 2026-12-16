import { useState } from 'react';
import type { ReactNode } from 'react';
import { MagnifyingGlassIcon, MapPinIcon } from '@heroicons/react/24/outline';
import { adminApi } from '../api/adminApi';
import type { FoundPlace } from '../api/adminApi';

// "15.35, 75.14", or a Google Maps link with the point in it ("@15.35,75.14", "q=15.35,75.14", "!3d15.35!4d75.14")
function pointFromText(text: string): { lat: number; lng: number } | null {
  const patterns = [/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/, /@(-?\d+\.\d+),(-?\d+\.\d+)/, /[?&](?:q|query|ll|destination)=(-?\d+\.\d+)(?:,|%2C)\s*(-?\d+\.\d+)/i, /^\s*(-?\d+\.\d+)\s*,\s*(-?\d+\.\d+)\s*$/];
  for (const pattern of patterns) {
    const match = text.match(pattern);
    if (match) {
      const point = { lat: Number(match[1]), lng: Number(match[2]) };
      if (Math.abs(point.lat) <= 90 && Math.abs(point.lng) <= 180) return point;
    }
  }
  return null;
}

// Finds a point for a place: search the map by name, use this computer's location, or paste a Google Maps link
export function PlaceFinder({ onPick, placeholder = 'Search: village, area or landmark, town' }: { onPick: (place: FoundPlace) => void; placeholder?: string }) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<FoundPlace[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const search = async () => {
    const text = query.trim();
    setError('');
    setResults(null);
    const pasted = pointFromText(text);
    if (pasted) {
      onPick({ name: 'Pinned point', address: '', ...pasted });
      setQuery('');
      return;
    }
    if (/goo\.gl|maps\.app/i.test(text)) {
      setError('Short links don\'t include the point. Open the link, then copy the long address from the browser bar, or right-click the spot in Google Maps and copy the numbers.');
      return;
    }
    if (text.length < 3) return;
    setBusy(true);
    try {
      const found = await adminApi.searchPlaces(text);
      setResults(found);
      if (found.length === 0) setError('Nothing found. Try the village or area, then the town.');
    } catch (err: any) {
      setError(err.response?.data?.error || 'Search is not working right now');
    } finally {
      setBusy(false);
    }
  };

  const here = () => {
    setError('');
    if (!navigator.geolocation) {
      setError('This browser can\'t share its location');
      return;
    }
    setBusy(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setBusy(false);
        onPick({ name: 'This computer\'s location', address: '', lat: position.coords.latitude, lng: position.coords.longitude });
      },
      () => {
        setBusy(false);
        setError('Location was not allowed. Search instead, or paste a Google Maps link.');
      },
      { enableHighAccuracy: true, timeout: 15000 },
    );
  };

  return (
    <div>
      <div className="flex flex-wrap gap-2">
        <input
          className="input-field min-w-0 flex-1"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); search(); } }}
          placeholder={placeholder}
        />
        <button type="button" className="btn-secondary shrink-0" onClick={search} disabled={busy}>
          <MagnifyingGlassIcon className="h-4 w-4" /> Find
        </button>
        <button type="button" className="btn-secondary shrink-0" onClick={here} disabled={busy} title="Use where this computer or phone is now">
          <MapPinIcon className="h-4 w-4" /> I'm here
        </button>
      </div>
      <p className="mt-1 text-xs text-gray-400">Or paste a Google Maps link, or numbers like 15.3518, 75.1380</p>
      {busy && <p className="mt-2 text-xs text-gray-500">Searching…</p>}
      {error && <p className="mt-2 text-xs text-red-600">{error}</p>}
      {results && results.length > 0 && (
        <ul className="mt-2 divide-y divide-gray-100 overflow-hidden rounded-xl border border-gray-200 bg-white">
          {results.map((place, index) => (
            <li key={`${place.lat},${place.lng},${index}`}>
              <button type="button" className="w-full px-3 py-2 text-left hover:bg-gray-50" onClick={() => { onPick(place); setResults(null); setQuery(''); }}>
                <p className="text-sm font-semibold text-gray-900">{place.name}</p>
                <p className="text-xs text-gray-500">{place.address}</p>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// A small "see it on Google Maps" link for a point
export function MapLink({ lat, lng, children = 'See on map' }: { lat: number; lng: number; children?: ReactNode }) {
  return (
    <a className="text-xs font-semibold text-[#173B2B] hover:underline" href={`https://www.google.com/maps/search/?api=1&query=${lat},${lng}`} target="_blank" rel="noreferrer">
      {children}
    </a>
  );
}
