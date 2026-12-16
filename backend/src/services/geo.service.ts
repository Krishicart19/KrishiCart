// Distances, place search and driving links, using free OpenStreetMap services:
// - road distance and the distance table for ordering stops: OSRM (router.project-osrm.org, with
//   routing.openstreetmap.de as a second server)
// - place search: Nominatim (nominatim.openstreetmap.org)
// Their public servers ask for light use (about one request a second, and a name for the app), so answers are kept for
// a day and requests are spaced out. When a server can't be reached, distances fall back to a straight line × 1.4.

import { TransportInputError } from './transport.service';

export type Point = { lat: number; lng: number };
export type DistanceSource = 'road' | 'straight';
export type Distance = { km: number; source: DistanceSource };
export type FoundPlace = { name: string; address: string; lat: number; lng: number };

// Bad input; controllers answer 400 with the message, like the rest of transport
export class GeoInputError extends TransportInputError {}

// Roads are rarely straight: a straight line is stretched by this much when the road map can't be reached
export const ROAD_FACTOR = 1.4;

// Points must be in India (roughly): a mistyped or zero point would give a silly fare
const INDIA = { minLat: 6, maxLat: 37.5, minLng: 68, maxLng: 97.5 };

const USER_AGENT = 'KrishiCart/1.0 (shop delivery app)';
const ROUTE_SERVERS = ['https://router.project-osrm.org', 'https://routing.openstreetmap.de/routed-car'];
const SEARCH_SERVER = 'https://nominatim.openstreetmap.org';
const TIMEOUT_MS = 6000;
const CACHE_MS = 24 * 60 * 60 * 1000;
const CACHE_SIZE = 2000;
// Most stops a route can have before the drop; the best order is found by trying every order
export const MAX_STOPS = 6;

// Reads a map point from a request; undefined when neither part was sent
export function pointFrom(lat: unknown, lng: unknown, label: string): Point | undefined {
  if ((lat === undefined || lat === null || lat === '') && (lng === undefined || lng === null || lng === '')) return undefined;
  const point = { lat: Number(lat), lng: Number(lng) };
  if (!Number.isFinite(point.lat) || !Number.isFinite(point.lng)
    || point.lat < INDIA.minLat || point.lat > INDIA.maxLat || point.lng < INDIA.minLng || point.lng > INDIA.maxLng) {
    throw new GeoInputError(`${label}: the map point is not in India. Pin it again.`);
  }
  // About 1 m is plenty, and keeps cached answers shared
  return { lat: Math.round(point.lat * 1e5) / 1e5, lng: Math.round(point.lng * 1e5) / 1e5 };
}

// Great-circle distance in km
export function straightKm(a: Point, b: Point): number {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLng = (b.lng - a.lng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

const roundKm = (km: number) => Math.round(km * 100) / 100;

function estimateKm(points: Point[]): number {
  let total = 0;
  for (let i = 1; i < points.length; i++) total += straightKm(points[i - 1], points[i]);
  return roundKm(total * ROAD_FACTOR);
}

class Cache<T> {
  private entries = new Map<string, { value: T; until: number }>();
  get(key: string): T | undefined {
    const entry = this.entries.get(key);
    if (!entry) return undefined;
    if (entry.until < Date.now()) {
      this.entries.delete(key);
      return undefined;
    }
    return entry.value;
  }
  set(key: string, value: T): void {
    if (this.entries.size >= CACHE_SIZE) this.entries.delete(this.entries.keys().next().value!);
    this.entries.set(key, { value, until: Date.now() + CACHE_MS });
  }
  clear(): void {
    this.entries.clear();
  }
}

// One request at a time to each service, at least this far apart
function spacedOut(gapMs: number) {
  let last = Promise.resolve();
  let lastAt = 0;
  return <T>(task: () => Promise<T>): Promise<T> => {
    const run = last.then(async () => {
      const wait = lastAt + gapMs - Date.now();
      if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
      lastAt = Date.now();
      return task();
    });
    last = run.then(() => undefined, () => undefined);
    return run;
  };
}
const routeQueue = spacedOut(250);
const searchQueue = spacedOut(1100);

async function getJson(url: string): Promise<any> {
  const response = await fetch(url, { headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' }, signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!response.ok) throw new Error(`${response.status} from ${new URL(url).host}`);
  return response.json();
}

const coords = (points: Point[]) => points.map((point) => `${point.lng},${point.lat}`).join(';');

// The services the app talks to. Tests swap these for stand-ins so they never go online
export const MapProvider = {
  // Road distance in km along the points in order, or null when no server answered
  async roadKm(points: Point[]): Promise<number | null> {
    for (const server of ROUTE_SERVERS) {
      try {
        const body = await routeQueue(() => getJson(`${server}/route/v1/driving/${coords(points)}?overview=false`));
        if (body.code === 'Ok' && typeof body.routes?.[0]?.distance === 'number') return body.routes[0].distance / 1000;
      } catch (error) {
        console.warn('Road distance failed:', error instanceof Error ? error.message : error);
      }
    }
    return null;
  },

  // Road km between every pair of points (row: from, column: to), or null
  async roadTable(points: Point[]): Promise<number[][] | null> {
    for (const server of ROUTE_SERVERS) {
      try {
        const body = await routeQueue(() => getJson(`${server}/table/v1/driving/${coords(points)}?annotations=distance`));
        const rows = body.distances;
        if (body.code === 'Ok' && Array.isArray(rows) && rows.every((row: unknown[]) => row.every((value) => typeof value === 'number'))) {
          return rows.map((row: number[]) => row.map((metres) => metres / 1000));
        }
      } catch (error) {
        console.warn('Distance table failed:', error instanceof Error ? error.message : error);
      }
    }
    return null;
  },

  async search(query: string): Promise<FoundPlace[]> {
    const url = `${SEARCH_SERVER}/search?format=jsonv2&addressdetails=0&limit=6&countrycodes=in&q=${encodeURIComponent(query)}`;
    const results = await searchQueue(() => getJson(url));
    return (Array.isArray(results) ? results : []).map((result: any) => {
      const address = String(result.display_name ?? '');
      return { name: String(result.name || address.split(',')[0] || 'Place'), address, lat: Number(result.lat), lng: Number(result.lon) };
    }).filter((place) => Number.isFinite(place.lat) && Number.isFinite(place.lng));
  },
};

const distanceCache = new Cache<number>();
const tableCache = new Cache<number[][]>();
const searchCache = new Cache<FoundPlace[]>();

export const GeoService = {
  // Distance along the points in order: by road when the map server answers, otherwise a straight line × 1.4.
  // The same points give the same answer for a day, so a quote and the booking that follows agree
  async distance(points: Point[]): Promise<Distance> {
    if (points.length < 2) return { km: 0, source: 'road' };
    const key = coords(points);
    const cached = distanceCache.get(key);
    if (cached !== undefined) return { km: cached, source: 'road' };
    const road = await MapProvider.roadKm(points);
    if (road === null) return { km: estimateKm(points), source: 'straight' };
    const km = roundKm(road);
    distanceCache.set(key, km);
    return { km, source: 'road' };
  },

  // The shortest order to visit the stops (starting at any of them) and finish at the drop. Returns the stops' indexes
  // in the new order and the distance
  async bestOrder(stops: Point[], drop: Point): Promise<{ order: number[]; km: number; source: DistanceSource }> {
    if (stops.length > MAX_STOPS) throw new GeoInputError(`A route can have up to ${MAX_STOPS} stops`);
    const points = [...stops, drop];
    const key = coords(points);
    let table = tableCache.get(key) ?? null;
    let source: DistanceSource = 'road';
    if (!table) {
      table = await MapProvider.roadTable(points);
      if (table) tableCache.set(key, table);
    }
    if (!table) {
      source = 'straight';
      table = points.map((from) => points.map((to) => straightKm(from, to) * ROAD_FACTOR));
    }
    const dropIndex = stops.length;
    let best: number[] = stops.map((_, index) => index);
    let bestKm = Infinity;
    for (const order of permutations(stops.map((_, index) => index))) {
      let km = 0;
      for (let i = 1; i < order.length; i++) km += table[order[i - 1]][order[i]];
      km += order.length ? table[order[order.length - 1]][dropIndex] : 0;
      // Keeps the order admin set when it is as short as any
      if (km < bestKm - 0.01) {
        best = order;
        bestKm = km;
      }
    }
    return { order: best, km: roundKm(bestKm), source };
  },

  async search(query: string): Promise<FoundPlace[]> {
    const text = query.trim().replace(/\s+/g, ' ');
    if (text.length < 3) throw new GeoInputError('Type at least 3 letters to search');
    if (text.length > 200) throw new GeoInputError('That is too long to search');
    const key = text.toLowerCase();
    const cached = searchCache.get(key);
    if (cached) return cached;
    const places = await MapProvider.search(text);
    searchCache.set(key, places);
    return places;
  },

  // For tests
  clearCaches(): void {
    distanceCache.clear();
    tableCache.clear();
    searchCache.clear();
  },
};

// Every order of the items; the first permutation is the items as given
function* permutations(items: number[]): Generator<number[]> {
  if (items.length <= 1) {
    yield items;
    return;
  }
  for (let i = 0; i < items.length; i++) {
    const rest = [...items.slice(0, i), ...items.slice(i + 1)];
    for (const tail of permutations(rest)) yield [items[i], ...tail];
  }
}

// Google Maps on the driver's phone: it opens the driving route through the stops to the drop, and picks the fastest
// roads with live traffic. Google Maps takes at most 3 stops in between on phones, so longer routes are split into
// parts, each starting where the last one ended. The first part starts from wherever the driver is
export const MAX_WAYPOINTS_PER_LINK = 3;

export function mapsLinks(points: Point[]): string[] {
  const at = (point: Point) => `${point.lat},${point.lng}`;
  const links: string[] = [];
  let start: Point | null = null;
  let index = 0;
  while (index < points.length) {
    // Up to 3 points in between, then the part's destination
    const part = points.slice(index, index + MAX_WAYPOINTS_PER_LINK + 1);
    const destination = part[part.length - 1];
    const waypoints = part.slice(0, -1);
    const params = new URLSearchParams({ api: '1' });
    if (start) params.set('origin', at(start));
    params.set('destination', at(destination));
    if (waypoints.length) params.set('waypoints', waypoints.map(at).join('|'));
    params.set('travelmode', 'driving');
    links.push(`https://www.google.com/maps/dir/?${params.toString()}`);
    start = destination;
    index += part.length;
  }
  return links;
}
