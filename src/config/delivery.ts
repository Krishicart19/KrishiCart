// Delivery charges and the delivery promise shown across the app.
// The rules must match backend/src/services/deliveryVehicle.service.ts, which charges the same when the order is placed.

import { fareFor } from './nammaGadi';

export const FREE_DELIVERY_THRESHOLD = 499;
export const DELIVERY_FEE = 40;

// Orders placed before this hour (24-hour clock, device time) are delivered the next day; later ones the day after
export const NEXT_DAY_CUTOFF_HOUR = 20;

// Free once the items (at selling price) reach the threshold; an empty cart has nothing to deliver.
// This is the two-wheeler's charge; a bigger vehicle chosen at checkout costs its base fare instead
export function deliveryFeeFor(itemsTotal: number): number {
  if (itemsTotal <= 0) return 0;
  return itemsTotal >= FREE_DELIVERY_THRESHOLD ? 0 : DELIVERY_FEE;
}

// Small orders go by two-wheeler with the rule above
export const STANDARD_VEHICLE_ID = 'two-wheeler';

export type Load = { weightKg: number; bulky: boolean };

// Weight from units such as "50 kg bag" or "20 litre bucket" (a litre counted as 1 kg). Boards and sheets
// ("8 x 4 ft sheet") and water tanks can't go on a two-wheeler, whatever they weigh
export function estimateLoad(items: { name: string; unit?: string | null; quantity: number }[]): Load {
  let weightKg = 0;
  let bulky = false;
  for (const item of items) {
    const unit = (item.unit ?? '').toLowerCase();
    const name = item.name.toLowerCase();
    if (/\bsheet\b|\d\s*ft\b/.test(unit) || /\btank\b/.test(name)) bulky = true;
    const kg = unit.match(/(\d+(?:\.\d+)?)\s*kg\b/);
    const litres = unit.match(/(\d+(?:\.\d+)?)\s*(?:l|litre|litres|liter|liters|ltr)\b/);
    const each = kg ? Number(kg[1]) : litres && !/\btank\b/.test(name) ? Number(litres[1]) : 0;
    weightKg += each * item.quantity;
  }
  return { weightKg: Math.round(weightKg), bulky };
}

export function vehicleFits(vehicle: { id: string; maxWeightKg: number }, load: Load): boolean {
  if (load.bulky && vehicle.id === STANDARD_VEHICLE_ID) return false;
  return vehicle.maxWeightKg <= 0 || load.weightKg <= vehicle.maxWeightKg;
}

type Rates = { id: string; baseFare: number; baseKm: number; perKmRate: number };

// What delivering the order by this vehicle costs, by distance from the shop when the customer pinned their location:
// - two-wheeler: the usual rule above covers its first baseKm; every started km after that adds its per-km rate
// - a bigger vehicle: its fare for the distance (base fare for the first baseKm, then per km)
// With no distance a bigger vehicle costs its base fare. A null vehicle (none set up) uses the two-wheeler rule
export function vehicleDeliveryFee(vehicle: Rates | null, itemsTotal: number, distanceKm: number | null = null): number {
  if (!vehicle || vehicle.id === STANDARD_VEHICLE_ID) {
    const usual = deliveryFeeFor(itemsTotal);
    if (!vehicle || distanceKm === null || itemsTotal <= 0) return usual;
    return usual + fareFor({ ...vehicle, baseFare: 0 }, distanceKm);
  }
  return distanceKm === null ? Math.round(vehicle.baseFare) : fareFor(vehicle, distanceKm);
}

export type DeliveryPromise = {
  // "tomorrow" before the cutoff, otherwise the weekday and date, e.g. "Wed, 29 Oct"
  arrival: string;
  // Time left to make the next-day cutoff, e.g. "2h 15m"; null once it has passed
  timeLeft: string | null;
};

export function deliveryPromise(now: Date = new Date()): DeliveryPromise {
  const cutoff = new Date(now);
  cutoff.setHours(NEXT_DAY_CUTOFF_HOUR, 0, 0, 0);

  if (now < cutoff) {
    const minutesLeft = Math.ceil((cutoff.getTime() - now.getTime()) / 60000);
    const hours = Math.floor(minutesLeft / 60);
    const minutes = minutesLeft % 60;
    return { arrival: 'tomorrow', timeLeft: hours > 0 ? `${hours}h ${minutes}m` : `${minutes}m` };
  }

  const arrival = new Date(now);
  arrival.setDate(arrival.getDate() + 2);
  return {
    arrival: arrival.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' }),
    timeLeft: null,
  };
}
