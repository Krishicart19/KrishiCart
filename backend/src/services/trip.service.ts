import { AppDataSource } from '../config/database';
import { Trip, TripStatus, PICKUP_SLOTS, PickupSlot } from '../entities/Trip';
import { VehicleType } from '../entities/VehicleType';
import { Driver } from '../entities/Driver';
import { User } from '../entities/User';
import { TransportInputError, fareFor, mobileNumber, text } from './transport.service';
import { Distance, GeoService, Point, pointFrom } from './geo.service';

const tripRepository = () => AppDataSource.getRepository(Trip);

// Trips a customer can have open at once (not yet delivered or cancelled), so a mistake can't flood the shop
export const MAX_OPEN_TRIPS = 3;
// How far ahead a pickup can be booked: today and the next 6 days
export const MAX_DAYS_AHEAD = 6;
export const MIN_DISTANCE_KM = 0.5;
export const MAX_DISTANCE_KM = 300;

const OPEN_STATUSES: TripStatus[] = ['booked', 'assigned', 'picked_up'];
// The customer can cancel until the goods are picked up
const CUSTOMER_CANCELLABLE: TripStatus[] = ['booked', 'assigned'];

// The shop works on India time, whatever the server's clock is set to
const SHOP_TIME_ZONE = 'Asia/Kolkata';

function shopToday(now: Date): string {
  return now.toLocaleDateString('en-CA', { timeZone: SHOP_TIME_ZONE });
}

function shopHour(now: Date): number {
  return Number(now.toLocaleString('en-GB', { timeZone: SHOP_TIME_ZONE, hour: '2-digit', hourCycle: 'h23' }));
}

function addDays(isoDate: string, days: number): string {
  const date = new Date(`${isoDate}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

// What the customer sees of a trip: the driver's name, phone and vehicle once one is assigned, never admin notes on the driver
export function tripForCustomer(trip: Trip) {
  const { driver, driverId, userId, ...rest } = trip;
  return {
    ...rest,
    fare: trip.finalFare ?? trip.estimatedFare,
    driver: driver && trip.status !== 'cancelled'
      ? { name: driver.name, mobile: driver.mobile, vehicleNumber: driver.vehicleNumber }
      : null,
  };
}

type BookingInput = Record<string, unknown>;

// Both ends pinned on the map: the distance comes from the road map, whatever the customer typed
function pinnedEnds(data: BookingInput): { pickup: Point; drop: Point } | null {
  const pickup = pointFrom(data.pickupLat, data.pickupLng, 'Pickup');
  const drop = pointFrom(data.dropLat, data.dropLng, 'Drop');
  return pickup && drop ? { pickup, drop } : null;
}

function checkDistance(km: number): void {
  if (km < MIN_DISTANCE_KM) throw new TransportInputError('Pickup and drop are at the same place. Check the pins.');
  if (km > MAX_DISTANCE_KM) throw new TransportInputError(`That is ${Math.round(km)} km. NammaGadi goes up to ${MAX_DISTANCE_KM} km.`);
}

// Pickup to drop by road, for the fare shown before booking
export async function quoteTrip(data: BookingInput): Promise<Distance> {
  const ends = pinnedEnds(data);
  if (!ends) throw new TransportInputError('Pin the pickup and the drop on the map');
  const distance = await GeoService.distance([ends.pickup, ends.drop]);
  checkDistance(distance.km);
  return distance;
}

export const TripService = {
  // Prices the trip on the server: any fare in the request is ignored
  async book(userId: string, data: BookingInput, now = new Date()): Promise<Trip> {
    const user = await AppDataSource.getRepository(User).findOneBy({ id: userId });
    if (!user) throw new TransportInputError('Sign in again to book');

    const open = await tripRepository().count({ where: OPEN_STATUSES.map((status) => ({ userId, status })) });
    if (open >= MAX_OPEN_TRIPS) {
      throw new TransportInputError(`You already have ${open} trips on the way. Please wait for one to finish, or call the shop.`);
    }

    const vehicle = typeof data.vehicleTypeId === 'string'
      ? await AppDataSource.getRepository(VehicleType).findOneBy({ id: data.vehicleTypeId, isActive: true })
      : null;
    if (!vehicle) throw new TransportInputError('Choose a vehicle');

    const pickupAddress = text(data, 'pickupAddress', 'Pickup address', 500, true)!;
    const dropAddress = text(data, 'dropAddress', 'Drop address', 500, true)!;
    if (pickupAddress.toLowerCase() === dropAddress.toLowerCase()) throw new TransportInputError('Pickup and drop addresses are the same');
    const goodsDescription = text(data, 'goodsDescription', 'What you are sending', 300, true)!;
    const dropContactName = text(data, 'dropContactName', 'Receiver name', 200, false) ?? null;
    const dropContactMobile = data.dropContactMobile === undefined || data.dropContactMobile === null || String(data.dropContactMobile).trim() === ''
      ? null
      : mobileNumber(data.dropContactMobile);

    // Pinned on the map: road distance. Otherwise the customer's own guess, which the shop checks on the call
    const ends = pinnedEnds(data);
    // A single pin is kept too, so admin can plan the route from it
    const pickupPin = pointFrom(data.pickupLat, data.pickupLng, 'Pickup') ?? null;
    const dropPin = pointFrom(data.dropLat, data.dropLng, 'Drop') ?? null;
    let distance: { km: number; source: Trip['distanceSource'] };
    if (ends) {
      distance = await GeoService.distance([ends.pickup, ends.drop]);
      checkDistance(distance.km);
    } else {
      const typed = Number(data.distanceKm);
      if (!Number.isFinite(typed) || typed < MIN_DISTANCE_KM || typed > MAX_DISTANCE_KM) {
        throw new TransportInputError(`Distance must be between ${MIN_DISTANCE_KM} and ${MAX_DISTANCE_KM} km`);
      }
      distance = { km: typed, source: 'customer' };
    }
    const distanceKm = distance.km;

    let approxWeightKg: number | null = null;
    if (data.approxWeightKg !== undefined && data.approxWeightKg !== null && data.approxWeightKg !== '') {
      approxWeightKg = Math.round(Number(data.approxWeightKg));
      if (!Number.isFinite(approxWeightKg) || approxWeightKg <= 0 || approxWeightKg > 100000) {
        throw new TransportInputError('Enter the weight in kg');
      }
      if (vehicle.maxWeightKg > 0 && approxWeightKg > vehicle.maxWeightKg) {
        throw new TransportInputError(`${vehicle.name} carries up to ${vehicle.maxWeightKg} kg. Choose a bigger vehicle.`);
      }
    }

    // No date and slot means as soon as possible
    let pickupDate: string | null = null;
    let pickupSlot: PickupSlot | null = null;
    if (data.pickupDate || data.pickupSlot) {
      if (typeof data.pickupSlot !== 'string' || !Object.prototype.hasOwnProperty.call(PICKUP_SLOTS, data.pickupSlot)) throw new TransportInputError('Choose a pickup time');
      if (typeof data.pickupDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(data.pickupDate)) throw new TransportInputError('Choose a pickup day');
      const today = shopToday(now);
      if (data.pickupDate < today || data.pickupDate > addDays(today, MAX_DAYS_AHEAD)) {
        throw new TransportInputError(`Pickup can be booked for today or up to ${MAX_DAYS_AHEAD} days ahead`);
      }
      pickupSlot = data.pickupSlot as PickupSlot;
      // A slot today needs at least an hour left in it
      if (data.pickupDate === today && shopHour(now) + 1 >= PICKUP_SLOTS[pickupSlot].end) {
        throw new TransportInputError('That time has passed. Choose a later time.');
      }
      pickupDate = data.pickupDate;
    }

    const trip = tripRepository().create({
      userId,
      userName: user.fullName,
      userMobile: user.mobileNumber,
      vehicleTypeId: vehicle.id,
      vehicleName: vehicle.name,
      pickupAddress,
      dropAddress,
      dropContactName,
      dropContactMobile,
      goodsDescription,
      approxWeightKg,
      loadingHelp: data.loadingHelp === true,
      pickupDate,
      pickupSlot,
      pickupLat: pickupPin?.lat ?? null,
      pickupLng: pickupPin?.lng ?? null,
      dropLat: dropPin?.lat ?? null,
      dropLng: dropPin?.lng ?? null,
      distanceKm: Math.round(distanceKm * 100) / 100,
      distanceSource: distance.source,
      estimatedFare: fareFor(vehicle, distanceKm),
      status: 'booked',
    });
    return tripRepository().save(trip);
  },

  async findForCustomer(userId: string): Promise<Trip[]> {
    return tripRepository().find({ where: { userId }, relations: { driver: true }, order: { createdAt: 'DESC' }, take: 50 });
  },

  // Customers can cancel their own trip until it is picked up; anyone else's trip looks like it doesn't exist
  async cancelByCustomer(userId: string, id: number): Promise<Trip | null> {
    const trip = await tripRepository().findOne({ where: { id, userId }, relations: { driver: true } });
    if (!trip) return null;
    if (!CUSTOMER_CANCELLABLE.includes(trip.status)) {
      throw new TransportInputError(trip.status === 'cancelled' ? 'This trip is already cancelled' : 'The goods are already picked up. Please call the shop.');
    }
    trip.status = 'cancelled';
    trip.cancelledBy = 'customer';
    return tripRepository().save(trip);
  },

  // Newest first, open trips before finished ones
  async findAll(): Promise<Trip[]> {
    const trips = await tripRepository().find({ relations: { driver: true }, order: { createdAt: 'DESC' }, take: 500 });
    return trips.sort((a, b) => Number(OPEN_STATUSES.includes(b.status)) - Number(OPEN_STATUSES.includes(a.status)));
  },

  async countNew(): Promise<number> {
    return tripRepository().countBy({ status: 'booked' });
  },

  // Admin: assign or change the driver, move the trip along, set the final fare or a note for the customer
  async updateByAdmin(id: number, data: Record<string, unknown>): Promise<Trip | null> {
    const trip = await tripRepository().findOne({ where: { id }, relations: { driver: true } });
    if (!trip) return null;
    const finished = trip.status === 'delivered' || trip.status === 'cancelled';

    if (data.driverId !== undefined) {
      if (finished || trip.status === 'picked_up') throw new TransportInputError('The driver can only be changed before pickup');
      const driver = await AppDataSource.getRepository(Driver).findOneBy({ id: Number(data.driverId) });
      if (!driver) throw new TransportInputError('Choose a driver');
      if (!driver.isActive) throw new TransportInputError(`${driver.name} is switched off`);
      trip.driverId = driver.id;
      trip.driver = driver;
      trip.status = 'assigned';
    }

    if (data.finalFare !== undefined) {
      if (data.finalFare === null || data.finalFare === '') {
        trip.finalFare = null;
      } else {
        const fare = Number(data.finalFare);
        if (!Number.isFinite(fare) || fare < 0 || fare > 1000000) throw new TransportInputError('Enter the fare in rupees');
        trip.finalFare = Math.round(fare * 100) / 100;
      }
    }

    if (data.adminNote !== undefined) trip.adminNote = text(data, 'adminNote', 'Note', 1000, false) ?? null;

    if (data.status !== undefined && data.status !== trip.status) {
      const next = data.status as TripStatus;
      // Each step only from the one before it; cancelling at any time until delivered
      const allowedFrom: Partial<Record<TripStatus, TripStatus[]>> = {
        picked_up: ['assigned'],
        delivered: ['picked_up'],
        cancelled: ['booked', 'assigned', 'picked_up'],
      };
      const from = allowedFrom[next];
      if (!from) throw new TransportInputError('Assign a driver to move the trip on');
      if (!from.includes(trip.status)) throw new TransportInputError(`A ${trip.status.replace('_', ' ')} trip can't be marked ${next.replace('_', ' ')}`);
      trip.status = next;
      if (next === 'cancelled') trip.cancelledBy = 'shop';
    }

    await tripRepository().save(trip);
    return tripRepository().findOne({ where: { id }, relations: { driver: true } });
  },
};
