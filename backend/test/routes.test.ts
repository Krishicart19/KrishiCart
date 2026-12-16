import { after, before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
// helpers must load first: it points the database at KrishiCart's _test database
import { app, bearer, loginAdmin, resetData, signUpCustomer, startTestDatabase, stopTestDatabase } from './helpers';
import { AppDataSource } from '../src/config/database';
import { deliveryChargeFor } from '../src/services/deliveryVehicle.service';
import { MapProvider, ROAD_FACTOR, mapsLinks, straightKm } from '../src/services/geo.service';

before(startTestDatabase);
after(stopTestDatabase);
beforeEach(resetData);

const XHR = { 'X-Requested-With': 'XMLHttpRequest' };
const SHOP = { lat: 15.35, lng: 75.14 };
const GODOWN = { lat: 15.36, lng: 75.15 };
const HOME = { lat: 15.4, lng: 75.2 };

const twoWheeler = { id: 'two-wheeler', baseFare: 50, baseKm: 3, perKmRate: 10 };
const tataAce = { id: 'tata-ace', baseFare: 300, baseKm: 3, perKmRate: 25 };

// The road map answers this many km for any route
function roadIs(km: number): void {
  MapProvider.roadKm = async () => km;
}

async function product(id: string, unit: string, price: number, name = id): Promise<string> {
  await AppDataSource.query(
    `INSERT INTO products (id, category_id, name, unit, price, rating, emoji, color, description)
     SELECT $1, id, $2, $3, $4, 0, '', '#FFFFFF', '' FROM categories LIMIT 1
     ON CONFLICT (id) DO UPDATE SET unit = $3, price = $4, name = $2`,
    [id, name, unit, price],
  );
  return id;
}

async function setShop(admin: Awaited<ReturnType<typeof loginAdmin>>) {
  const response = await admin.post('/api/admin/places').set(XHR).send({ name: 'KrishiCart shop', address: 'Main road', ...SHOP, isShop: true });
  assert.equal(response.status, 201);
  return response.body;
}

async function placeOrder(customer: Awaited<ReturnType<typeof signUpCustomer>>, items: { productId: string; quantity: number }[], extra: Record<string, unknown> = {}) {
  return request(app).post('/api/orders').set(bearer(customer.token)).send({
    userName: 'Buyer', userMobile: customer.mobileNumber, deliveryAddress: 'Farm road', pinCode: '580020', paymentMethod: 'COD', items, ...extra,
  });
}

describe('delivery charge by distance', () => {
  it('two-wheeler: the usual rule covers the first 3 km, then ₹10 for every started km', () => {
    assert.equal(deliveryChargeFor(twoWheeler, 300, 2.5), 40);
    assert.equal(deliveryChargeFor(twoWheeler, 600, 3), 0);
    assert.equal(deliveryChargeFor(twoWheeler, 300, 5.2), 40 + 3 * 10);
    assert.equal(deliveryChargeFor(twoWheeler, 600, 5.2), 30);
    assert.equal(deliveryChargeFor(twoWheeler, 300, null), 40);
  });

  it('a bigger vehicle costs its fare for the distance, or its base fare when the distance is unknown', () => {
    assert.equal(deliveryChargeFor(tataAce, 5000, 2), 300);
    assert.equal(deliveryChargeFor(tataAce, 5000, 10.4), 300 + 8 * 25);
    assert.equal(deliveryChargeFor(tataAce, 5000, null), 300);
  });
});

describe('orders with a pinned delivery location', () => {
  it('charges by road distance from the shop and keeps the pin and the distance', async () => {
    const admin = await loginAdmin();
    await setShop(admin);
    roadIs(10.4);
    const customer = await signUpCustomer();
    const cement = await product('r-cement', '50 kg bag', 350);
    const response = await placeOrder(customer, [{ productId: cement, quantity: 10 }], { vehicleTypeId: 'tata-ace', dropLat: HOME.lat, dropLng: HOME.lng });
    assert.equal(response.status, 201);
    const { order } = response.body;
    assert.equal(order.deliveryFee, 300 + 8 * 25);
    assert.equal(Number(order.totalAmount), 3500 + 500);
    assert.equal(order.distanceKm, 10.4);
    assert.equal(order.distanceSource, 'road');
    assert.deepEqual([order.dropLat, order.dropLng], [HOME.lat, HOME.lng]);
  });

  it('the quote gives the same distance checkout charges by', async () => {
    const admin = await loginAdmin();
    await setShop(admin);
    roadIs(7.25);
    const customer = await signUpCustomer();
    const quote = await request(app).post('/api/orders/delivery-quote').set(bearer(customer.token)).send(HOME);
    assert.equal(quote.status, 200);
    assert.deepEqual(quote.body, { distanceKm: 7.25, source: 'road' });
  });

  it('falls back to a straight line × 1.4 when the road map does not answer', async () => {
    const admin = await loginAdmin();
    await setShop(admin);
    const customer = await signUpCustomer();
    const quote = await request(app).post('/api/orders/delivery-quote').set(bearer(customer.token)).send(HOME);
    assert.equal(quote.body.source, 'straight');
    assert.equal(quote.body.distanceKm, Math.round(straightKm(SHOP, HOME) * ROAD_FACTOR * 100) / 100);
  });

  it('without the shop on the map, charges as before', async () => {
    roadIs(50);
    const customer = await signUpCustomer();
    const cement = await product('r-cement', '50 kg bag', 350);
    const response = await placeOrder(customer, [{ productId: cement, quantity: 10 }], { vehicleTypeId: 'tata-ace', dropLat: HOME.lat, dropLng: HOME.lng });
    assert.equal(response.body.order.deliveryFee, 300);
    assert.equal(response.body.order.distanceKm, null);
    const quote = await request(app).post('/api/orders/delivery-quote').set(bearer(customer.token)).send(HOME);
    assert.deepEqual(quote.body, { distanceKm: null, source: null });
  });

  it('refuses pins outside India and places too far away', async () => {
    const admin = await loginAdmin();
    await setShop(admin);
    const customer = await signUpCustomer();
    const lock = await product('r-lock', '1 set', 300);
    const outside = await placeOrder(customer, [{ productId: lock, quantity: 1 }], { dropLat: 51.5, dropLng: -0.1 });
    assert.equal(outside.status, 400);
    roadIs(450);
    const far = await placeOrder(customer, [{ productId: lock, quantity: 1 }], { dropLat: HOME.lat, dropLng: HOME.lng });
    assert.equal(far.status, 400);
    assert.match(far.body.error, /up to 300 km/);
  });
});

describe('NammaGadi trips with pins', () => {
  const booking = {
    vehicleTypeId: 'tata-ace', pickupAddress: 'Godown, Hubli', dropAddress: 'Farm, Dharwad', goodsDescription: 'Cement bags', distanceKm: 3,
    pickupLat: GODOWN.lat, pickupLng: GODOWN.lng, dropLat: HOME.lat, dropLng: HOME.lng,
  };

  it('prices by road distance, whatever km the customer typed', async () => {
    roadIs(12.2);
    const customer = await signUpCustomer();
    const quote = await request(app).post('/api/trips/quote').set(bearer(customer.token)).send(booking);
    assert.deepEqual(quote.body, { distanceKm: 12.2, source: 'road' });
    const response = await request(app).post('/api/trips').set(bearer(customer.token)).send(booking);
    assert.equal(response.status, 201);
    assert.equal(response.body.distanceKm, 12.2);
    assert.equal(response.body.distanceSource, 'road');
    assert.equal(response.body.estimatedFare, 300 + 10 * 25);
  });

  it('without both pins, uses the typed distance as before', async () => {
    const customer = await signUpCustomer();
    const response = await request(app).post('/api/trips').set(bearer(customer.token)).send({ ...booking, dropLat: undefined, dropLng: undefined, distanceKm: 6 });
    assert.equal(response.status, 201);
    assert.equal(response.body.distanceSource, 'customer');
    assert.equal(response.body.estimatedFare, 300 + 3 * 25);
    // The one pin is kept for planning the route
    assert.equal(response.body.pickupLat, GODOWN.lat);
  });

  it('refuses pins at the same spot', async () => {
    roadIs(0.1);
    const customer = await signUpCustomer();
    const response = await request(app).post('/api/trips').set(bearer(customer.token)).send(booking);
    assert.equal(response.status, 400);
    assert.match(response.body.error, /same place/);
  });
});

describe('places', () => {
  it('needs a map point, and only one place is the shop', async () => {
    const admin = await loginAdmin();
    const noPoint = await admin.post('/api/admin/places').set(XHR).send({ name: 'Godown' });
    assert.equal(noPoint.status, 400);
    const first = await setShop(admin);
    const second = await admin.post('/api/admin/places').set(XHR).send({ name: 'New shop', ...GODOWN, isShop: true });
    assert.equal(second.status, 201);
    const list = (await admin.get('/api/admin/places').set(XHR)).body;
    assert.equal(list.filter((place: any) => place.isShop).length, 1);
    assert.equal(list.find((place: any) => place.id === first.id).isShop, false);
  });

  it('searches the map for signed-in customers only', async () => {
    MapProvider.search = async (query) => [{ name: query, address: `${query}, Karnataka`, lat: 15.3, lng: 75.1 }];
    const anonymous = await request(app).get('/api/places/search?q=Hubli');
    assert.equal(anonymous.status, 401);
    const customer = await signUpCustomer();
    const found = await request(app).get('/api/places/search?q=Hubli').set(bearer(customer.token));
    assert.equal(found.status, 200);
    assert.equal(found.body[0].address, 'Hubli, Karnataka');
    const tooShort = await request(app).get('/api/places/search?q=H').set(bearer(customer.token));
    assert.equal(tooShort.status, 400);
  });
});

describe('routes with stops and a checklist', () => {
  async function orderWithTwoMaterials() {
    const admin = await loginAdmin();
    await setShop(admin);
    const customer = await signUpCustomer();
    const cement = await product('r-cement', '50 kg bag', 350, 'Cement');
    const pipe = await product('r-pipe', '1 piece', 200, 'PVC pipe');
    const response = await placeOrder(customer, [{ productId: cement, quantity: 10 }, { productId: pipe, quantity: 5 }], { vehicleTypeId: 'tata-ace', dropLat: HOME.lat, dropLng: HOME.lng });
    assert.equal(response.status, 201);
    return { admin, orderId: response.body.order.id as number };
  }

  it('an order starts as one stop at the shop with everything ordered', async () => {
    const { admin, orderId } = await orderWithTwoMaterials();
    const route = (await admin.get(`/api/admin/routes/order/${orderId}`).set(XHR)).body;
    assert.equal(route.planned, false);
    assert.equal(route.stops.length, 1);
    assert.equal(route.stops[0].name, 'KrishiCart shop');
    assert.deepEqual(route.stops[0].items.map((item: any) => [item.name, item.quantity]), [['Cement (50 kg bag)', '10'], ['PVC pipe (1 piece)', '5']]);
    assert.equal(route.links.length, 1);
    assert.deepEqual(route.problems, []);
  });

  it('admin splits materials over two stops; the shortest order is found; driver gets the route on WhatsApp', async () => {
    const { admin, orderId } = await orderWithTwoMaterials();
    // Planned the long way round: the far stop first
    const far = { lat: 15.2, lng: 75.0 };
    const saved = await admin.put(`/api/admin/routes/order/${orderId}`).set(XHR).send({
      stops: [
        { name: 'Pipe dealer', address: 'Old town', ...GODOWN, items: [{ name: 'PVC pipe', quantity: '5' }] },
        { name: 'Cement godown', ...far, items: [{ name: 'Cement', quantity: '10 bags' }] },
      ],
    });
    assert.equal(saved.status, 200);
    assert.equal(saved.body.planned, true);
    assert.ok(saved.body.routeKm > 0);

    const shortest = await admin.post(`/api/admin/routes/order/${orderId}/shortest`).set(XHR);
    assert.equal(shortest.status, 200);
    assert.deepEqual(shortest.body.stops.map((stop: any) => stop.name), ['Cement godown', 'Pipe dealer']);
    assert.ok(shortest.body.routeKm < saved.body.routeKm);
    const [{ route_km }] = await AppDataSource.query('SELECT route_km FROM orders WHERE id = $1', [orderId]);
    assert.equal(Number(route_km), shortest.body.routeKm);

    // The Google Maps link goes through both stops to the customer
    const link = new URL(shortest.body.links[0]);
    assert.equal(link.searchParams.get('destination'), `${HOME.lat},${HOME.lng}`);
    assert.equal(link.searchParams.get('waypoints'), `${far.lat},${far.lng}|${GODOWN.lat},${GODOWN.lng}`);
    assert.equal(shortest.body.whatsapp, null);
    assert.match(shortest.body.message, /1\. Pick up at Cement godown\*\n☐ Cement × 10 bags/);
    assert.match(shortest.body.message, /Collect ₹[\d,]+ cash on delivery\./);

    const driver = await admin.post('/api/admin/drivers').set(XHR).send({ name: 'Raju', mobile: '9876543210', vehicleTypeId: 'tata-ace', vehicleNumber: 'KA25AB1234' });
    await admin.put(`/api/admin/orders/${orderId}/driver`).set(XHR).send({ driverId: driver.body.id });
    const withDriver = (await admin.get(`/api/admin/routes/order/${orderId}`).set(XHR)).body;
    assert.ok(withDriver.whatsapp.startsWith('https://wa.me/919876543210?text='));
    assert.ok(decodeURIComponent(withDriver.whatsapp).includes('google.com/maps/dir/'));
  });

  it('ticks items loaded and delivered', async () => {
    const { admin, orderId } = await orderWithTwoMaterials();
    const before = await admin.put(`/api/admin/routes/order/${orderId}/check`).set(XHR).send({ stopId: 1, index: 0, field: 'loaded', value: true });
    assert.equal(before.status, 400);
    const saved = (await admin.put(`/api/admin/routes/order/${orderId}`).set(XHR).send({ stops: [{ name: 'Shop', ...SHOP, items: [{ name: 'Cement', quantity: '10' }] }] })).body;
    const ticked = await admin.put(`/api/admin/routes/order/${orderId}/check`).set(XHR).send({ stopId: saved.stops[0].id, index: 0, field: 'loaded', value: true });
    assert.equal(ticked.status, 200);
    assert.deepEqual(ticked.body.stops[0].items[0], { name: 'Cement', quantity: '10', loaded: true, delivered: false });
  });

  it('a trip route suggests the fare for the whole route, and admin can pin a missing drop', async () => {
    roadIs(20);
    const customer = await signUpCustomer();
    const trip = (await request(app).post('/api/trips').set(bearer(customer.token)).send({
      vehicleTypeId: 'tata-ace', pickupAddress: 'Godown', dropAddress: 'Farm', goodsDescription: 'Tiles', distanceKm: 8, pickupLat: GODOWN.lat, pickupLng: GODOWN.lng,
    })).body;
    const admin = await loginAdmin();
    const unpinned = (await admin.get(`/api/admin/routes/trip/${trip.id}`).set(XHR)).body;
    assert.deepEqual(unpinned.problems, ['Pin the drop on the map']);
    assert.deepEqual(unpinned.links, []);

    const route = await admin.put(`/api/admin/routes/trip/${trip.id}`).set(XHR).send({ stops: unpinned.stops, drop: HOME });
    assert.equal(route.status, 200);
    assert.equal(route.body.routeKm, 20);
    assert.deepEqual(route.body.fare, { charged: 300 + 5 * 25, forRoute: 300 + 17 * 25 });
  });

  it('a finished job keeps its route', async () => {
    const { admin, orderId } = await orderWithTwoMaterials();
    await admin.put(`/api/admin/orders/${orderId}/status`).set(XHR).send({ orderStatus: 'delivered' });
    const response = await admin.put(`/api/admin/routes/order/${orderId}`).set(XHR).send({ stops: [{ name: 'Shop', ...SHOP }] });
    assert.equal(response.status, 400);
  });

  it('long routes are split into Google Maps parts of up to 3 stops each', () => {
    const points = Array.from({ length: 6 }, (_, index) => ({ lat: 15 + index / 100, lng: 75 }));
    const links = mapsLinks(points).map((link) => new URL(link).searchParams);
    assert.equal(links.length, 2);
    assert.equal(links[0].get('origin'), null);
    assert.equal(links[0].get('waypoints')!.split('|').length, 3);
    assert.equal(links[1].get('origin'), links[0].get('destination'));
    assert.equal(links[1].get('destination'), '15.05,75');
  });
});
