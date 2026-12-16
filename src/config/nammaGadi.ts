// NammaGadi (book a goods vehicle): the fare rule and pickup times.
// Must match backend/src/services/transport.service.ts (fareFor) and backend/src/entities/Trip.ts (PICKUP_SLOTS),
// which work out the real fare and check the time when the trip is booked

export type PickupSlot = 'morning' | 'afternoon' | 'evening';

export const PICKUP_SLOTS: { key: PickupSlot; label: string; start: number; end: number }[] = [
  { key: 'morning', label: '8 AM – 12 PM', start: 8, end: 12 },
  { key: 'afternoon', label: '12 PM – 4 PM', start: 12, end: 16 },
  { key: 'evening', label: '4 PM – 8 PM', start: 16, end: 20 },
];

export const slotLabel = (slot: string | null) => PICKUP_SLOTS.find((item) => item.key === slot)?.label ?? '';

// Days a pickup can be booked for: today and the next 6
export const MAX_DAYS_AHEAD = 6;
export const MIN_DISTANCE_KM = 0.5;
export const MAX_DISTANCE_KM = 300;

// Base fare for the first baseKm, then perKmRate for every started km after that
export function fareFor(vehicle: { baseFare: number; baseKm: number; perKmRate: number }, distanceKm: number): number {
  const extraKm = Math.max(0, Math.ceil(Math.round((distanceKm - vehicle.baseKm) * 100) / 100));
  return Math.round(vehicle.baseFare + extraKm * vehicle.perKmRate);
}

// YYYY-MM-DD on this phone's calendar
export function isoDate(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

export type PickupDay = { date: string; label: string; sublabel: string };

// "Today", "Tomorrow", then "Fri" with "19 Dec" under it
export function pickupDays(now: Date = new Date()): PickupDay[] {
  return Array.from({ length: MAX_DAYS_AHEAD + 1 }, (_, index) => {
    const day = new Date(now);
    day.setDate(now.getDate() + index);
    const label = index === 0 ? 'Today' : index === 1 ? 'Tomorrow' : day.toLocaleDateString('en-IN', { weekday: 'short' });
    return { date: isoDate(day), label, sublabel: day.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) };
  });
}

// A slot today needs at least an hour left in it (same rule as the server)
export function slotOpen(slot: { end: number }, date: string, now: Date = new Date()): boolean {
  return date !== isoDate(now) || now.getHours() + 1 < slot.end;
}

// "Fri, 19 Dec"
export function dayLabel(date: string): string {
  const [year, month, day] = date.split('-').map(Number);
  return new Date(year, month - 1, day).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
}
