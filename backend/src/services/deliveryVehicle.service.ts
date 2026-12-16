import { AppDataSource } from '../config/database';
import { VehicleType } from '../entities/VehicleType';
import { fareFor } from './transport.service';

// How a shop order is delivered: the customer picks a vehicle at checkout.
// Must match the app's src/config/delivery.ts, which shows the same choices and charges.

// Small orders go by two-wheeler with the usual rule: free from ₹499, otherwise ₹40
export const STANDARD_VEHICLE_ID = 'two-wheeler';
export const FREE_DELIVERY_THRESHOLD = 499;
export const DELIVERY_FEE = 40;

export type Load = {
  // Worked out from units such as "50 kg bag" or "20 litre bucket" (a litre counted as 1 kg); items without a weight add 0
  weightKg: number;
  // Boards and sheets ("8 x 4 ft sheet") and water tanks can't go on a two-wheeler, whatever they weigh
  bulky: boolean;
};

type LoadItem = { name: string; unit: string | null; quantity: number };

export function estimateLoad(items: LoadItem[]): Load {
  let weightKg = 0;
  let bulky = false;
  for (const item of items) {
    const unit = (item.unit ?? '').toLowerCase();
    const name = item.name.toLowerCase();
    if (/\bsheet\b|\d\s*ft\b/.test(unit) || /\btank\b/.test(name)) bulky = true;
    const kg = unit.match(/(\d+(?:\.\d+)?)\s*kg\b/);
    const litres = unit.match(/(\d+(?:\.\d+)?)\s*(?:l|litre|litres|liter|liters|ltr)\b/);
    // A water tank's litres are what it holds, not what it weighs
    const each = kg ? Number(kg[1]) : litres && !/\btank\b/.test(name) ? Number(litres[1]) : 0;
    weightKg += each * item.quantity;
  }
  return { weightKg: Math.round(weightKg), bulky };
}

export function vehicleFits(vehicle: Pick<VehicleType, 'id' | 'maxWeightKg'>, load: Load): boolean {
  if (load.bulky && vehicle.id === STANDARD_VEHICLE_ID) return false;
  return vehicle.maxWeightKg <= 0 || load.weightKg <= vehicle.maxWeightKg;
}

// What delivery costs, by distance from the shop when the customer pinned their location:
// - two-wheeler: the usual rule (free from ₹499, otherwise ₹40) covers its first baseKm; every started km after that
//   adds its per-km rate, also on free orders
// - a bigger vehicle: its fare for the distance (base fare for the first baseKm, then per km)
// With no distance (not pinned, or the shop isn't on the map yet) a bigger vehicle costs its base fare
export function deliveryChargeFor(
  vehicle: Pick<VehicleType, 'id' | 'baseFare' | 'baseKm' | 'perKmRate'> | null,
  itemsTotal: number,
  distanceKm: number | null = null,
): number {
  if (!vehicle || vehicle.id === STANDARD_VEHICLE_ID) {
    const usual = itemsTotal >= FREE_DELIVERY_THRESHOLD ? 0 : DELIVERY_FEE;
    if (!vehicle || distanceKm === null) return usual;
    return usual + fareFor({ ...vehicle, baseFare: 0 }, distanceKm);
  }
  return distanceKm === null ? Math.round(vehicle.baseFare) : fareFor(vehicle, distanceKm);
}

export class DeliveryVehicleError extends Error {}

// The vehicle an order goes by: the customer's choice if it is in use and big enough, otherwise refused; with no
// choice (older app versions) the smallest vehicle that fits. Null only if the shop has switched every vehicle off,
// and then the usual two-wheeler charge applies
export async function chooseDeliveryVehicle(vehicleTypeId: unknown, load: Load): Promise<VehicleType | null> {
  const vehicles = await AppDataSource.getRepository(VehicleType).find({ where: { isActive: true }, order: { sortOrder: 'ASC', name: 'ASC' } });
  if (vehicles.length === 0) return null;
  if (vehicleTypeId !== undefined && vehicleTypeId !== null && vehicleTypeId !== '') {
    const chosen = vehicles.find((vehicle) => vehicle.id === vehicleTypeId);
    if (!chosen) throw new DeliveryVehicleError('That delivery vehicle is not available. Please choose another.');
    if (!vehicleFits(chosen, load)) throw new DeliveryVehicleError(`Your order is too big for a ${chosen.name}. Please choose a bigger vehicle.`);
    return chosen;
  }
  return vehicles.find((vehicle) => vehicleFits(vehicle, load)) ?? vehicles[vehicles.length - 1];
}
