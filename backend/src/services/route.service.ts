import { AppDataSource } from '../config/database';
import { RouteStop, StopItem } from '../entities/RouteStop';
import { Trip } from '../entities/Trip';
import { Order } from '../entities/Order';
import { VehicleType } from '../entities/VehicleType';
import { Driver } from '../entities/Driver';
import { PICKUP_SLOTS } from '../entities/Trip';
import { TransportInputError, fareFor, text } from './transport.service';
import { GeoService, MAX_STOPS, Point, mapsLinks, pointFrom } from './geo.service';
import { PlaceService } from './place.service';
import { deliveryChargeFor } from './deliveryVehicle.service';

// A route is what the driver does for one trip or shop order: the stops in order, each with a checklist of what to
// load there, and then the drop. Admin plans it; until then it is the one obvious stop (the customer's pickup for a
// trip, the shop for an order).

export type RouteKind = 'trip' | 'order';
export const ROUTE_KINDS: RouteKind[] = ['trip', 'order'];
export const MAX_ITEMS_PER_STOP = 40;

const stopRepository = () => AppDataSource.getRepository(RouteStop);

type StopPlan = { name: string; address: string | null; lat: number; lng: number; items: StopItem[] };

type Job =
  | { kind: 'trip'; trip: Trip }
  | { kind: 'order'; order: Order };

async function loadJob(kind: RouteKind, id: number): Promise<Job | null> {
  if (kind === 'trip') {
    const trip = await AppDataSource.getRepository(Trip).findOne({ where: { id }, relations: { driver: true } });
    return trip && { kind, trip };
  }
  const order = await AppDataSource.getRepository(Order).findOne({ where: { id }, relations: { items: true, driver: true } });
  return order && { kind, order };
}

const ownerWhere = (job: Job) => (job.kind === 'trip' ? { tripId: job.trip.id } : { orderId: job.order.id });
const jobId = (job: Job) => (job.kind === 'trip' ? job.trip.id : job.order.id);
const finished = (job: Job) => (job.kind === 'trip'
  ? job.trip.status === 'delivered' || job.trip.status === 'cancelled'
  : job.order.orderStatus === 'delivered' || job.order.orderStatus === 'cancelled');

function dropOf(job: Job): { name: string; mobile: string; address: string; point: Point | null } {
  if (job.kind === 'trip') {
    const { trip } = job;
    return {
      name: trip.dropContactName ?? trip.userName,
      mobile: trip.dropContactMobile ?? trip.userMobile,
      address: trip.dropAddress,
      point: trip.dropLat !== null && trip.dropLng !== null ? { lat: trip.dropLat, lng: trip.dropLng } : null,
    };
  }
  const { order } = job;
  return {
    name: order.userName,
    mobile: order.userMobile,
    address: `${order.deliveryAddress} – ${order.pinCode}`,
    point: order.dropLat !== null && order.dropLng !== null ? { lat: order.dropLat, lng: order.dropLng } : null,
  };
}

// Before admin plans anything: a trip starts at the customer's pickup with their goods; an order at the shop with
// everything ordered
async function defaultStops(job: Job): Promise<StopPlan[]> {
  if (job.kind === 'trip') {
    const { trip } = job;
    if (trip.pickupLat === null || trip.pickupLng === null) return [];
    return [{
      name: 'Pickup',
      address: trip.pickupAddress,
      lat: trip.pickupLat,
      lng: trip.pickupLng,
      items: [{ name: trip.goodsDescription, quantity: trip.approxWeightKg ? `about ${trip.approxWeightKg} kg` : '', loaded: false, delivered: false }],
    }];
  }
  const shop = await PlaceService.shop();
  if (!shop) return [];
  return [{
    name: shop.name,
    address: shop.address,
    lat: shop.lat,
    lng: shop.lng,
    items: (job.order.items ?? []).map((item) => ({
      name: item.unit ? `${item.productName} (${item.unit})` : item.productName,
      quantity: String(item.quantity),
      loaded: false,
      delivered: false,
    })),
  }];
}

const kmText = (km: number) => `${Number.isInteger(km) ? km : km.toFixed(1)} km`;
const rupees = (amount: number) => `₹${Number(amount).toLocaleString('en-IN')}`;

// The message admin sends the driver on WhatsApp: every stop with its checklist, the drop, what to collect, and the
// Google Maps route
function driverMessage(job: Job, stops: StopPlan[], routeKm: number | null, links: string[]): string {
  const drop = dropOf(job);
  const lines: string[] = [];
  if (job.kind === 'trip') {
    const { trip } = job;
    lines.push(`*NammaGadi trip #${trip.id}* · ${trip.vehicleName}`);
    const slot = trip.pickupSlot ? PICKUP_SLOTS[trip.pickupSlot]?.label : null;
    lines.push(`Pickup: ${trip.pickupDate ? `${trip.pickupDate}, ${slot ?? ''}` : 'as soon as possible'}`);
    lines.push(`Customer: ${trip.userName} · ${trip.userMobile}`);
  } else {
    lines.push(`*KrishiCart order #${job.order.id}*${job.order.vehicleName ? ` · ${job.order.vehicleName}` : ''}`);
  }
  if (routeKm !== null) lines.push(`Route: ${kmText(routeKm)}`);
  stops.forEach((stop, index) => {
    lines.push('', `*${index + 1}. Pick up at ${stop.name}*`);
    if (stop.address) lines.push(stop.address);
    for (const item of stop.items) lines.push(`${item.loaded ? '☑' : '☐'} ${item.name}${item.quantity ? ` × ${item.quantity}` : ''}`);
  });
  lines.push('', `*Deliver to: ${drop.name}* · ${drop.mobile}`, drop.address);
  lines.push('', 'Check every item at each stop, and again when you hand it over.');
  if (job.kind === 'trip') {
    lines.push(`Collect ${rupees(job.trip.finalFare ?? job.trip.estimatedFare)} (cash or UPI) after delivery.`);
    if (job.trip.loadingHelp) lines.push('The customer asked for help loading and unloading.');
  } else if (job.order.paymentMethod === 'COD') {
    lines.push(`Collect ${rupees(Number(job.order.totalAmount))} cash on delivery.`);
  } else {
    lines.push(job.order.paymentStatus === 'verified' ? 'Paid online. Collect nothing.' : 'Payment not confirmed yet. Call the shop before handing over.');
  }
  if (links.length > 0) {
    lines.push('', '*Route on Google Maps* (shows the quickest road):');
    links.forEach((link, index) => lines.push(links.length > 1 ? `Part ${index + 1}: ${link}` : link));
  }
  return lines.join('\n');
}

async function vehicleOf(job: Job): Promise<VehicleType | null> {
  const id = job.kind === 'trip' ? job.trip.vehicleTypeId : job.order.vehicleTypeId;
  return id ? AppDataSource.getRepository(VehicleType).findOneBy({ id }) : null;
}

// What admin sees: the stops, the distance, the fare that distance would cost, and the driver's links
async function viewOf(job: Job) {
  const saved = await stopRepository().find({ where: ownerWhere(job), order: { position: 'ASC' } });
  const stops = saved.length > 0 ? saved : await defaultStops(job);
  const drop = dropOf(job);
  const problems: string[] = [];
  if (stops.length === 0) problems.push(job.kind === 'order' ? 'Set the shop on the map (Places page) or add a stop' : 'Pin the pickup on the map');
  if (!drop.point) problems.push('Pin the drop on the map');

  const points = drop.point ? [...stops.map(({ lat, lng }) => ({ lat, lng })), drop.point] : [];
  const routeKm = stops.length > 0 && drop.point ? (await GeoService.distance(points)).km : null;
  const links = stops.length > 0 && drop.point ? mapsLinks(points) : [];
  const message = driverMessage(job, stops, routeKm, links);
  const driver: Driver | null = job.kind === 'trip' ? job.trip.driver : job.order.driver;

  const vehicle = await vehicleOf(job);
  let charged: number | null;
  let forRoute: number | null = null;
  if (job.kind === 'trip') {
    charged = job.trip.finalFare ?? job.trip.estimatedFare;
    if (vehicle && routeKm !== null) forRoute = fareFor(vehicle, routeKm);
  } else {
    charged = job.order.deliveryFee;
    const itemsTotal = (job.order.items ?? []).reduce((sum, item) => sum + Number(item.price) * item.quantity, 0);
    if (vehicle && routeKm !== null) forRoute = deliveryChargeFor(vehicle, itemsTotal, routeKm);
  }

  return {
    kind: job.kind,
    id: jobId(job),
    finished: finished(job),
    planned: saved.length > 0,
    vehicleName: vehicle?.name ?? (job.kind === 'trip' ? job.trip.vehicleName : job.order.vehicleName),
    driver: driver ? { name: driver.name, mobile: driver.mobile, vehicleNumber: driver.vehicleNumber } : null,
    stops: stops.map((stop) => ({ id: 'id' in stop ? (stop as RouteStop).id : null, name: stop.name, address: stop.address, lat: stop.lat, lng: stop.lng, items: stop.items })),
    drop: { name: drop.name, mobile: drop.mobile, address: drop.address, lat: drop.point?.lat ?? null, lng: drop.point?.lng ?? null },
    routeKm,
    fare: { charged, forRoute },
    problems,
    links,
    message,
    whatsapp: driver ? `https://wa.me/91${driver.mobile}?text=${encodeURIComponent(message)}` : null,
  };
}

export type RouteView = Awaited<ReturnType<typeof viewOf>>;

function stopsFrom(data: Record<string, unknown>): StopPlan[] {
  if (!Array.isArray(data.stops)) throw new TransportInputError('Send the list of stops');
  if (data.stops.length === 0) throw new TransportInputError('Add at least one stop');
  if (data.stops.length > MAX_STOPS) throw new TransportInputError(`A route can have up to ${MAX_STOPS} stops`);
  return data.stops.map((raw: unknown, index: number) => {
    const stop = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
    const label = `Stop ${index + 1}`;
    const name = text(stop, 'name', `${label}: name`, 100, true)!;
    const address = text(stop, 'address', `${label}: address`, 500, false) ?? null;
    const point = pointFrom(stop.lat, stop.lng, label);
    if (!point) throw new TransportInputError(`${label}: set it on the map`);
    const rawItems = stop.items === undefined ? [] : stop.items;
    if (!Array.isArray(rawItems)) throw new TransportInputError(`${label}: the checklist must be a list`);
    if (rawItems.length > MAX_ITEMS_PER_STOP) throw new TransportInputError(`${label}: up to ${MAX_ITEMS_PER_STOP} items`);
    const items = rawItems.map((rawItem: unknown) => {
      const item = (rawItem && typeof rawItem === 'object' ? rawItem : {}) as Record<string, unknown>;
      return {
        name: text(item, 'name', `${label}: material`, 120, true)!,
        quantity: text(item, 'quantity', `${label}: quantity`, 40, false) ?? '',
        loaded: item.loaded === true,
        delivered: item.delivered === true,
      };
    });
    return { name, address, ...point, items };
  });
}

async function saveRouteKm(job: Job, routeKm: number | null): Promise<void> {
  if (job.kind === 'trip') await AppDataSource.getRepository(Trip).update(job.trip.id, { routeKm });
  else await AppDataSource.getRepository(Order).update(job.order.id, { routeKm });
}

async function replaceStops(job: Job, stops: StopPlan[]): Promise<void> {
  await AppDataSource.transaction(async (manager) => {
    await manager.delete(RouteStop, ownerWhere(job));
    await manager.save(stops.map((stop, position) => manager.create(RouteStop, { ...ownerWhere(job), ...stop, position })));
  });
}

async function refreshRouteKm(job: Job, stops: StopPlan[]): Promise<void> {
  const drop = dropOf(job).point;
  const routeKm = drop && stops.length > 0 ? (await GeoService.distance([...stops.map(({ lat, lng }) => ({ lat, lng })), drop])).km : null;
  await saveRouteKm(job, routeKm);
}

export const RouteService = {
  async get(kind: RouteKind, id: number): Promise<RouteView | null> {
    const job = await loadJob(kind, id);
    return job && viewOf(job);
  },

  // Replaces the stops (and can pin the drop, when the customer didn't): admin sends the whole route each time
  async save(kind: RouteKind, id: number, data: Record<string, unknown>): Promise<RouteView | null> {
    let job = await loadJob(kind, id);
    if (!job) return null;
    if (finished(job)) throw new TransportInputError('This is finished; its route can no longer change');
    const stops = stopsFrom(data);
    if (data.drop !== undefined && data.drop !== null) {
      const dropData = data.drop as Record<string, unknown>;
      const point = pointFrom(dropData.lat, dropData.lng, 'Drop');
      if (point) {
        if (job.kind === 'trip') await AppDataSource.getRepository(Trip).update(job.trip.id, { dropLat: point.lat, dropLng: point.lng });
        else await AppDataSource.getRepository(Order).update(job.order.id, { dropLat: point.lat, dropLng: point.lng });
        job = (await loadJob(kind, id))!;
      }
    }
    await replaceStops(job, stops);
    await refreshRouteKm(job, stops);
    return viewOf((await loadJob(kind, id))!);
  },

  // Puts the stops in the order with the least driving, ending at the drop
  async shortestOrder(kind: RouteKind, id: number): Promise<RouteView | null> {
    const job = await loadJob(kind, id);
    if (!job) return null;
    if (finished(job)) throw new TransportInputError('This is finished; its route can no longer change');
    const drop = dropOf(job).point;
    if (!drop) throw new TransportInputError('Pin the drop on the map first');
    const saved = await stopRepository().find({ where: ownerWhere(job), order: { position: 'ASC' } });
    const stops: StopPlan[] = saved.length > 0
      ? saved.map(({ name, address, lat, lng, items }) => ({ name, address, lat, lng, items }))
      : await defaultStops(job);
    if (stops.length === 0) throw new TransportInputError('Add a stop first');
    const { order } = await GeoService.bestOrder(stops.map(({ lat, lng }) => ({ lat, lng })), drop);
    const reordered = order.map((index) => stops[index]);
    await replaceStops(job, reordered);
    await refreshRouteKm(job, reordered);
    return viewOf((await loadJob(kind, id))!);
  },

  // Ticks one checklist line: loaded at its stop, or handed over at the drop
  async check(kind: RouteKind, id: number, data: Record<string, unknown>): Promise<RouteView | null> {
    const job = await loadJob(kind, id);
    if (!job) return null;
    const stop = await stopRepository().findOneBy({ id: Number(data.stopId), ...ownerWhere(job) });
    if (!stop) throw new TransportInputError('Save the route before ticking items');
    const index = Number(data.index);
    if (!Number.isInteger(index) || !stop.items[index]) throw new TransportInputError('No such item on this stop');
    if (data.field !== 'loaded' && data.field !== 'delivered') throw new TransportInputError('Tick loaded or delivered');
    stop.items = stop.items.map((item, at) => (at === index ? { ...item, [data.field as string]: data.value === true } : item));
    await stopRepository().save(stop);
    return viewOf(job);
  },
};
