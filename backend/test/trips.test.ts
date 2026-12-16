import { after, before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
// helpers must load first: it points the database at KrishiCart's _test database
import { app, bearer, loginAdmin, resetData, signUpCustomer, startTestDatabase, stopTestDatabase } from './helpers';

before(startTestDatabase);
after(stopTestDatabase);
beforeEach(resetData);

const XHR = { 'X-Requested-With': 'XMLHttpRequest' };

// The shop's date (India time), days from today, as YYYY-MM-DD
function shopDate(daysAhead: number): string {
  const date = new Date(Date.now() + daysAhead * 24 * 60 * 60 * 1000);
  return date.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
}

const booking = {
  vehicleTypeId: 'tata-ace',
  pickupAddress: 'Shop yard, Main Road',
  dropAddress: 'Site 4, Temple Street',
  goodsDescription: '20 bags of cement',
  approxWeightKg: 500,
  distanceKm: 7.2,
};

async function book(token: string, body: Record<string, unknown> = booking) {
  return request(app).post('/api/trips').set(bearer(token)).send(body);
}

async function addDriver(admin: Awaited<ReturnType<typeof loginAdmin>>, mobile = '9876543210') {
  const response = await admin.post('/api/admin/drivers').set(XHR).send({ name: 'Ravi', mobile, vehicleTypeId: 'tata-ace', vehicleNumber: 'OD02AB1234', notes: 'secret admin note' });
  return response.body.id as number;
}

describe('booking a vehicle', () => {
  it('books a trip priced on the server, ignoring any fare sent', async () => {
    const customer = await signUpCustomer({ fullName: 'Asha' });
    const response = await book(customer.token, { ...booking, estimatedFare: 1, fare: 1, status: 'delivered' });
    assert.equal(response.status, 201);
    assert.equal(response.body.estimatedFare, 300 + 5 * 25);
    assert.equal(response.body.fare, 425);
    assert.equal(response.body.status, 'booked');
    assert.equal(response.body.vehicleName, 'Tata Ace');
    assert.equal(response.body.userName, 'Asha');
    assert.equal(response.body.pickupDate, null);
    assert.equal(response.body.driver, null);
  });

  it('needs a signed-in customer', async () => {
    assert.equal((await request(app).post('/api/trips').send(booking)).status, 401);
  });

  it('refuses missing addresses, a switched-off vehicle, a bad distance or too much weight', async () => {
    const customer = await signUpCustomer();
    assert.equal((await book(customer.token, { ...booking, dropAddress: '  ' })).status, 400);
    assert.equal((await book(customer.token, { ...booking, dropAddress: booking.pickupAddress })).status, 400);
    assert.equal((await book(customer.token, { ...booking, distanceKm: 0 })).status, 400);
    assert.equal((await book(customer.token, { ...booking, distanceKm: 'far' })).status, 400);
    const heavy = await book(customer.token, { ...booking, vehicleTypeId: 'two-wheeler', approxWeightKg: 200 });
    assert.equal(heavy.status, 400);
    assert.match(heavy.body.error, /Two-wheeler carries up to 20 kg/);
    const admin = await loginAdmin();
    await admin.put('/api/admin/vehicle-types/tata-ace').set(XHR).send({ isActive: false });
    assert.equal((await book(customer.token)).status, 400);
  });

  it('books a pickup slot for a later day, but not a past day or a slot without a day', async () => {
    const customer = await signUpCustomer();
    const later = await book(customer.token, { ...booking, pickupDate: shopDate(1), pickupSlot: 'morning' });
    assert.equal(later.status, 201);
    assert.equal(later.body.pickupDate, shopDate(1));
    assert.equal(later.body.pickupSlot, 'morning');
    assert.equal((await book(customer.token, { ...booking, pickupDate: shopDate(-1), pickupSlot: 'morning' })).status, 400);
    assert.equal((await book(customer.token, { ...booking, pickupDate: shopDate(10), pickupSlot: 'morning' })).status, 400);
    assert.equal((await book(customer.token, { ...booking, pickupSlot: 'morning' })).status, 400);
    assert.equal((await book(customer.token, { ...booking, pickupDate: shopDate(1), pickupSlot: 'toString' })).status, 400);
  });

  it('allows at most 3 open trips at once', async () => {
    const customer = await signUpCustomer();
    for (let i = 0; i < 3; i++) assert.equal((await book(customer.token)).status, 201);
    const fourth = await book(customer.token);
    assert.equal(fourth.status, 400);
    assert.match(fourth.body.error, /already have 3 trips/);
  });
});

describe("a customer's trips", () => {
  it('lists only their own trips, newest first', async () => {
    const asha = await signUpCustomer();
    const binu = await signUpCustomer();
    await book(asha.token);
    await book(asha.token, { ...booking, goodsDescription: 'Plywood sheets' });
    await book(binu.token);
    const response = await request(app).get('/api/trips').set(bearer(asha.token));
    assert.equal(response.status, 200);
    assert.deepEqual(response.body.map((trip: { goodsDescription: string }) => trip.goodsDescription), ['Plywood sheets', '20 bags of cement']);
    assert.equal(response.body[0].userId, undefined);
  });

  it('can cancel before pickup, not after, and not someone else\'s', async () => {
    const asha = await signUpCustomer();
    const binu = await signUpCustomer();
    const { body: trip } = await book(asha.token);
    assert.equal((await request(app).put(`/api/trips/${trip.id}/cancel`).set(bearer(binu.token))).status, 404);
    const cancelled = await request(app).put(`/api/trips/${trip.id}/cancel`).set(bearer(asha.token));
    assert.equal(cancelled.status, 200);
    assert.equal(cancelled.body.status, 'cancelled');
    assert.equal(cancelled.body.cancelledBy, 'customer');

    const admin = await loginAdmin();
    const driverId = await addDriver(admin);
    const { body: second } = await book(asha.token);
    await admin.put(`/api/admin/trips/${second.id}`).set(XHR).send({ driverId });
    await admin.put(`/api/admin/trips/${second.id}`).set(XHR).send({ status: 'picked_up' });
    assert.equal((await request(app).put(`/api/trips/${second.id}/cancel`).set(bearer(asha.token))).status, 400);
  });
});

describe('admin trips', () => {
  it('assigning a driver shows the customer the driver, but not admin notes', async () => {
    const customer = await signUpCustomer();
    const { body: trip } = await book(customer.token);
    const admin = await loginAdmin();
    assert.equal((await admin.get('/api/admin/trips/new-count').set(XHR)).body.count, 1);
    const driverId = await addDriver(admin);

    const assigned = await admin.put(`/api/admin/trips/${trip.id}`).set(XHR).send({ driverId });
    assert.equal(assigned.status, 200);
    assert.equal(assigned.body.status, 'assigned');
    assert.equal(assigned.body.driver.notes, 'secret admin note');
    assert.equal((await admin.get('/api/admin/trips/new-count').set(XHR)).body.count, 0);

    const [mine] = (await request(app).get('/api/trips').set(bearer(customer.token))).body;
    assert.deepEqual(mine.driver, { name: 'Ravi', mobile: '9876543210', vehicleNumber: 'OD02AB1234' });
  });

  it('moves a trip step by step and sets the final fare the customer sees', async () => {
    const customer = await signUpCustomer();
    const { body: trip } = await book(customer.token);
    const admin = await loginAdmin();
    const url = `/api/admin/trips/${trip.id}`;
    assert.equal((await admin.put(url).set(XHR).send({ status: 'picked_up' })).status, 400);
    assert.equal((await admin.put(url).set(XHR).send({ status: 'assigned' })).status, 400);
    await admin.put(url).set(XHR).send({ driverId: await addDriver(admin) });
    assert.equal((await admin.put(url).set(XHR).send({ status: 'delivered' })).status, 400);
    assert.equal((await admin.put(url).set(XHR).send({ status: 'picked_up', finalFare: 480, adminNote: 'Longer road' })).status, 200);
    const delivered = await admin.put(url).set(XHR).send({ status: 'delivered' });
    assert.equal(delivered.body.status, 'delivered');
    assert.equal((await admin.put(url).set(XHR).send({ status: 'cancelled' })).status, 400);

    const [mine] = (await request(app).get('/api/trips').set(bearer(customer.token))).body;
    assert.equal(mine.fare, 480);
    assert.equal(mine.estimatedFare, 425);
    assert.equal(mine.adminNote, 'Longer road');
  });

  it('refuses a switched-off driver, and keeps drivers with trips from being removed', async () => {
    const customer = await signUpCustomer();
    const { body: trip } = await book(customer.token);
    const admin = await loginAdmin();
    const driverId = await addDriver(admin);
    await admin.put(`/api/admin/drivers/${driverId}`).set(XHR).send({ isActive: false });
    assert.equal((await admin.put(`/api/admin/trips/${trip.id}`).set(XHR).send({ driverId })).status, 400);
    await admin.put(`/api/admin/drivers/${driverId}`).set(XHR).send({ isActive: true });
    await admin.put(`/api/admin/trips/${trip.id}`).set(XHR).send({ driverId });
    const removal = await admin.delete(`/api/admin/drivers/${driverId}`).set(XHR);
    assert.equal(removal.status, 400);
    assert.match(removal.body.error, /Switch them off/);
  });

  it('cancelling by the shop is shown as such, and hides the driver from the customer', async () => {
    const customer = await signUpCustomer();
    const { body: trip } = await book(customer.token);
    const admin = await loginAdmin();
    await admin.put(`/api/admin/trips/${trip.id}`).set(XHR).send({ driverId: await addDriver(admin) });
    const cancelled = await admin.put(`/api/admin/trips/${trip.id}`).set(XHR).send({ status: 'cancelled' });
    assert.equal(cancelled.body.cancelledBy, 'shop');
    const [mine] = (await request(app).get('/api/trips').set(bearer(customer.token))).body;
    assert.equal(mine.status, 'cancelled');
    assert.equal(mine.driver, null);
  });
});
