import { after, before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
// helpers must load first: it points the database at KrishiCart's _test database
import { app, bearer, loginAdmin, resetData, signUpCustomer, startTestDatabase, stopTestDatabase } from './helpers';
import { AppDataSource } from '../src/config/database';
import { estimateLoad, vehicleFits } from '../src/services/deliveryVehicle.service';

before(startTestDatabase);
after(stopTestDatabase);
beforeEach(resetData);

const XHR = { 'X-Requested-With': 'XMLHttpRequest' };

// A product of its own for each test, so the units and prices are known
async function product(id: string, unit: string, price: number, name = id): Promise<string> {
  await AppDataSource.query(
    `INSERT INTO products (id, category_id, name, unit, price, rating, emoji, color, description)
     SELECT $1, id, $2, $3, $4, 0, '', '#FFFFFF', '' FROM categories LIMIT 1
     ON CONFLICT (id) DO UPDATE SET unit = $3, price = $4, name = $2`,
    [id, name, unit, price],
  );
  return id;
}

async function order(token: string, mobile: string, items: { productId: string; quantity: number }[], vehicleTypeId?: string) {
  return request(app).post('/api/orders').set(bearer(token)).send({
    userName: 'Buyer', userMobile: mobile, deliveryAddress: 'x', pinCode: '411001', paymentMethod: 'COD', items, vehicleTypeId,
  });
}

describe('load of an order', () => {
  it('adds up kg and litres, and marks sheets and tanks as bulky', () => {
    assert.deepEqual(estimateLoad([{ name: 'Cement', unit: '50 kg bag', quantity: 10 }]), { weightKg: 500, bulky: false });
    assert.deepEqual(estimateLoad([{ name: 'Paint', unit: '20 litre bucket', quantity: 2 }, { name: 'Lock', unit: '1 set', quantity: 3 }]), { weightKg: 40, bulky: false });
    assert.equal(estimateLoad([{ name: 'Plywood', unit: '8 x 4 ft sheet', quantity: 1 }]).bulky, true);
    assert.deepEqual(estimateLoad([{ name: 'Overhead Water Tank', unit: '500 litre', quantity: 1 }]), { weightKg: 0, bulky: true });
  });

  it('keeps bulky things off the two-wheeler', () => {
    assert.equal(vehicleFits({ id: 'two-wheeler', maxWeightKg: 20 }, { weightKg: 5, bulky: true }), false);
    assert.equal(vehicleFits({ id: 'three-wheeler', maxWeightKg: 500 }, { weightKg: 5, bulky: true }), true);
    assert.equal(vehicleFits({ id: 'three-wheeler', maxWeightKg: 500 }, { weightKg: 501, bulky: false }), false);
  });
});

describe('vehicle at checkout', () => {
  it('a small order goes by two-wheeler with the usual ₹40 / free rule', async () => {
    const customer = await signUpCustomer();
    const lock = await product('t-lock', '1 set', 300);
    const small = await order(customer.token, customer.mobileNumber, [{ productId: lock, quantity: 1 }]);
    assert.equal(small.status, 201);
    assert.equal(small.body.order.vehicleTypeId, 'two-wheeler');
    assert.equal(small.body.order.deliveryFee, 40);
    assert.equal(Number(small.body.order.totalAmount), 340);
    const big = await order(customer.token, customer.mobileNumber, [{ productId: lock, quantity: 2 }], 'two-wheeler');
    assert.equal(big.body.order.deliveryFee, 0);
  });

  it('without a choice, picks the smallest vehicle that fits and charges its base fare', async () => {
    const customer = await signUpCustomer();
    const cement = await product('t-cement', '50 kg bag', 350);
    const response = await order(customer.token, customer.mobileNumber, [{ productId: cement, quantity: 10 }]);
    assert.equal(response.body.order.vehicleTypeId, 'three-wheeler');
    assert.equal(response.body.order.vehicleName, '3-wheeler');
    assert.equal(response.body.order.deliveryFee, 200);
    assert.equal(Number(response.body.order.totalAmount), 3500 + 200);
  });

  it('a bigger vehicle the customer picks costs its base fare, even on a large order', async () => {
    const customer = await signUpCustomer();
    const cement = await product('t-cement', '50 kg bag', 350);
    const response = await order(customer.token, customer.mobileNumber, [{ productId: cement, quantity: 4 }], 'tata-ace');
    assert.equal(response.status, 201);
    assert.equal(response.body.order.deliveryFee, 300);
    assert.equal(Number(response.body.order.totalAmount), 1400 + 300);
  });

  it('refuses a vehicle too small for the order, or one that is switched off', async () => {
    const customer = await signUpCustomer();
    const cement = await product('t-cement', '50 kg bag', 350);
    const plywood = await product('t-ply', '8 x 4 ft sheet', 2000);
    const heavy = await order(customer.token, customer.mobileNumber, [{ productId: cement, quantity: 2 }], 'two-wheeler');
    assert.equal(heavy.status, 400);
    assert.match(heavy.body.error, /too big for a Two-wheeler/);
    assert.equal((await order(customer.token, customer.mobileNumber, [{ productId: plywood, quantity: 1 }], 'two-wheeler')).status, 400);
    const admin = await loginAdmin();
    await admin.put('/api/admin/vehicle-types/tata-ace').set(XHR).send({ isActive: false });
    assert.equal((await order(customer.token, customer.mobileNumber, [{ productId: cement, quantity: 1 }], 'tata-ace')).status, 400);
    assert.equal((await order(customer.token, customer.mobileNumber, [{ productId: cement, quantity: 1 }], 'rocket')).status, 400);
  });

  it('uses the rates set in admin', async () => {
    const admin = await loginAdmin();
    await admin.put('/api/admin/vehicle-types/three-wheeler').set(XHR).send({ baseFare: 180 });
    const customer = await signUpCustomer();
    const cement = await product('t-cement', '50 kg bag', 350);
    const response = await order(customer.token, customer.mobileNumber, [{ productId: cement, quantity: 2 }], 'three-wheeler');
    assert.equal(response.body.order.deliveryFee, 180);
  });
});

describe('driver for an order', () => {
  it('admin assigns a driver; the customer sees name, phone and vehicle, not admin notes', async () => {
    const customer = await signUpCustomer();
    const cement = await product('t-cement', '50 kg bag', 350);
    const { body } = await order(customer.token, customer.mobileNumber, [{ productId: cement, quantity: 10 }]);
    const admin = await loginAdmin();
    const { body: driver } = await admin.post('/api/admin/drivers').set(XHR)
      .send({ name: 'Ravi', mobile: '9876543210', vehicleTypeId: 'three-wheeler', vehicleNumber: 'OD02AB1234', notes: 'secret' });

    const assigned = await admin.put(`/api/admin/orders/${body.order.id}/driver`).set(XHR).send({ driverId: driver.id });
    assert.equal(assigned.status, 200);
    assert.equal(assigned.body.driver.notes, 'secret');
    const listed = (await admin.get('/api/admin/orders').set(XHR)).body.find((item: { id: number }) => item.id === body.order.id);
    assert.equal(listed.driver.name, 'Ravi');

    const mine = await request(app).get(`/api/orders/user/${customer.userId}`).set(bearer(customer.token));
    assert.deepEqual(mine.body[0].driver, { name: 'Ravi', mobile: '9876543210', vehicleNumber: 'OD02AB1234' });
    const one = await request(app).get(`/api/orders/${body.order.id}`).set(bearer(customer.token));
    assert.equal(one.body.driver.notes, undefined);

    assert.equal((await admin.delete(`/api/admin/drivers/${driver.id}`).set(XHR)).status, 400);
  });

  it('refuses a switched-off driver, or a delivered order', async () => {
    const customer = await signUpCustomer();
    const lock = await product('t-lock', '1 set', 300);
    const { body } = await order(customer.token, customer.mobileNumber, [{ productId: lock, quantity: 1 }]);
    const admin = await loginAdmin();
    const { body: driver } = await admin.post('/api/admin/drivers').set(XHR)
      .send({ name: 'Ravi', mobile: '9876543210', vehicleTypeId: 'two-wheeler', vehicleNumber: 'OD02AB1234' });
    await admin.put(`/api/admin/drivers/${driver.id}`).set(XHR).send({ isActive: false });
    assert.equal((await admin.put(`/api/admin/orders/${body.order.id}/driver`).set(XHR).send({ driverId: driver.id })).status, 400);
    await admin.put(`/api/admin/drivers/${driver.id}`).set(XHR).send({ isActive: true });
    await admin.put(`/api/admin/orders/${body.order.id}/status`).set(XHR).send({ orderStatus: 'delivered' });
    assert.equal((await admin.put(`/api/admin/orders/${body.order.id}/driver`).set(XHR).send({ driverId: driver.id })).status, 400);
    assert.equal((await admin.put('/api/admin/orders/999999/driver').set(XHR).send({ driverId: driver.id })).status, 404);
  });
});
