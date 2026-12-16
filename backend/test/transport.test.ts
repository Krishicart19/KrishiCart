import { after, before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
// helpers must load first: it points the database at KrishiCart's _test database
import { app, bearer, loginAdmin, resetData, signUpCustomer, startTestDatabase, stopTestDatabase } from './helpers';
import { fareFor } from '../src/services/transport.service';

before(startTestDatabase);
after(stopTestDatabase);
beforeEach(resetData);

const XHR = { 'X-Requested-With': 'XMLHttpRequest' };
const tataAce = { baseFare: 300, baseKm: 3, perKmRate: 25 };

describe('fare rule', () => {
  it('charges only the base fare up to the included km', () => {
    assert.equal(fareFor(tataAce, 0), 300);
    assert.equal(fareFor(tataAce, 3), 300);
  });

  it('charges every started km after the included km', () => {
    assert.equal(fareFor(tataAce, 3.1), 325);
    assert.equal(fareFor(tataAce, 7.2), 300 + 5 * 25);
    assert.equal(fareFor(tataAce, 10), 300 + 7 * 25);
  });

  it('refuses a negative or missing distance', () => {
    assert.throws(() => fareFor(tataAce, -1));
    assert.throws(() => fareFor(tataAce, Number.NaN));
  });
});

describe('admin vehicle rates', () => {
  it('lists the four starting vehicles in order, with rates as numbers', async () => {
    const admin = await loginAdmin();
    const response = await admin.get('/api/admin/vehicle-types').set(XHR);
    assert.equal(response.status, 200);
    assert.deepEqual(response.body.map((vehicle: { id: string }) => vehicle.id), ['two-wheeler', 'three-wheeler', 'tata-ace', 'pickup-8ft']);
    assert.equal(response.body[2].baseFare, 300);
    assert.equal(response.body[2].perKmRate, 25);
  });

  it('changed rates are used for the fare', async () => {
    const admin = await loginAdmin();
    const update = await admin.put('/api/admin/vehicle-types/tata-ace').set(XHR).send({ baseFare: 350, perKmRate: '30' });
    assert.equal(update.status, 200);
    assert.equal(update.body.baseFare, 350);
    const fare = await admin.get('/api/admin/vehicle-types/tata-ace/fare?km=5').set(XHR);
    assert.equal(fare.body.fare, 350 + 2 * 30);
  });

  it('refuses negative or non-number rates', async () => {
    const admin = await loginAdmin();
    assert.equal((await admin.put('/api/admin/vehicle-types/tata-ace').set(XHR).send({ baseFare: -5 })).status, 400);
    assert.equal((await admin.put('/api/admin/vehicle-types/tata-ace').set(XHR).send({ perKmRate: 'abc' })).status, 400);
  });

  it('adds a new vehicle type at the end of the list', async () => {
    const admin = await loginAdmin();
    const response = await admin.post('/api/admin/vehicle-types').set(XHR).send({ name: 'Tractor trolley', baseFare: 600, baseKm: 3, perKmRate: 40 });
    assert.equal(response.status, 201);
    assert.equal(response.body.id, 'tractor-trolley');
    assert.equal(response.body.sortOrder, 5);
  });

  it('is for admins only', async () => {
    const customer = await signUpCustomer();
    assert.equal((await request(app).get('/api/admin/vehicle-types').set(XHR).set(bearer(customer.token))).status, 401);
    assert.equal((await request(app).get('/api/admin/drivers').set(XHR)).status, 401);
  });
});

describe('vehicles in the app', () => {
  it('lists only vehicles in use, without admin details', async () => {
    const admin = await loginAdmin();
    await admin.put('/api/admin/vehicle-types/pickup-8ft').set(XHR).send({ isActive: false });
    const response = await request(app).get('/api/vehicle-types');
    assert.equal(response.status, 200);
    assert.deepEqual(response.body.map((vehicle: { id: string }) => vehicle.id), ['two-wheeler', 'three-wheeler', 'tata-ace']);
    assert.equal(response.body[0].baseFare, 50);
    assert.equal(response.body[0].isActive, undefined);
  });
});

describe('admin drivers', () => {
  const ravi = { name: 'Ravi Kumar', mobile: '+91 98765 43210', vehicleTypeId: 'tata-ace', vehicleNumber: 'od 02 ab 1234' };

  it('adds a driver, tidying the mobile and vehicle number', async () => {
    const admin = await loginAdmin();
    const response = await admin.post('/api/admin/drivers').set(XHR).send(ravi);
    assert.equal(response.status, 201);
    assert.equal(response.body.mobile, '9876543210');
    assert.equal(response.body.vehicleNumber, 'OD 02 AB 1234');
    assert.equal(response.body.vehicleType.name, 'Tata Ace');
    assert.equal(response.body.isActive, true);
  });

  it('refuses a bad mobile, an unknown vehicle or a mobile another driver has', async () => {
    const admin = await loginAdmin();
    assert.equal((await admin.post('/api/admin/drivers').set(XHR).send({ ...ravi, mobile: '12345' })).status, 400);
    assert.equal((await admin.post('/api/admin/drivers').set(XHR).send({ ...ravi, vehicleTypeId: 'rocket' })).status, 400);
    assert.equal((await admin.post('/api/admin/drivers').set(XHR).send(ravi)).status, 201);
    const duplicate = await admin.post('/api/admin/drivers').set(XHR).send({ ...ravi, name: 'Someone else' });
    assert.equal(duplicate.status, 400);
    assert.match(duplicate.body.error, /Ravi Kumar already has this mobile number/);
  });

  it('edits, switches off and removes a driver', async () => {
    const admin = await loginAdmin();
    const { body: driver } = await admin.post('/api/admin/drivers').set(XHR).send(ravi);
    const edited = await admin.put(`/api/admin/drivers/${driver.id}`).set(XHR).send({ vehicleTypeId: 'pickup-8ft', isActive: false });
    assert.equal(edited.status, 200);
    assert.equal(edited.body.vehicleType.id, 'pickup-8ft');
    assert.equal(edited.body.isActive, false);
    assert.equal((await admin.delete(`/api/admin/drivers/${driver.id}`).set(XHR)).status, 200);
    assert.equal((await admin.get('/api/admin/drivers').set(XHR)).body.length, 0);
    assert.equal((await admin.delete(`/api/admin/drivers/${driver.id}`).set(XHR)).status, 404);
  });
});
