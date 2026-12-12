import { after, before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import request from 'supertest';
// helpers must load first: it points the database at KrishiCart's _test database
import { anyProduct, app, bearer, loginAdmin, resetData, signUpCustomer, startTestDatabase, stopTestDatabase } from './helpers';
import { AppDataSource } from '../src/config/database';

before(startTestDatabase);
after(stopTestDatabase);
beforeEach(resetData);

const XHR = { 'X-Requested-With': 'XMLHttpRequest' };

async function placeOrder(paymentMethod: 'UPI' | 'COD') {
  const customer = await signUpCustomer();
  const product = await anyProduct();
  const response = await request(app).post('/api/orders').set(bearer(customer.token)).send({
    userName: 'Buyer', userMobile: customer.mobileNumber, deliveryAddress: 'x', pinCode: '411001', paymentMethod,
    items: [{ productId: product.id, quantity: 1 }],
  });
  return response.body.order.id as number;
}

describe('admin session', () => {
  it('keeps the token in an httpOnly cookie, not in the response', async () => {
    await AppDataSource.query('INSERT INTO admins (name, email, password, role) VALUES ($1, $2, $3, $4)',
      ['Cookie', 'cookie@example.com', await bcrypt.hash('adminpass12345', 10), 'admin']);
    const login = await request(app).post('/api/admin/auth/login').send({ email: 'cookie@example.com', password: 'adminpass12345' });
    assert.equal(login.status, 200);
    assert.equal(login.body.token, undefined);
    const cookie = String(login.headers['set-cookie']);
    assert.match(cookie, /kc_admin=/);
    assert.match(cookie, /HttpOnly/);
    assert.match(cookie, /SameSite=Strict/);
  });

  it('refuses requests without the X-Requested-With header (cross-site protection)', async () => {
    const agent = await loginAdmin();
    assert.equal((await agent.get('/api/admin/auth/profile')).status, 403);
  });

  it('refuses customer tokens', async () => {
    const customer = await signUpCustomer();
    assert.equal((await request(app).get('/api/admin/orders').set(XHR).set(bearer(customer.token))).status, 401);
  });

  it('logging out revokes the session', async () => {
    const agent = await loginAdmin();
    assert.equal((await agent.post('/api/admin/auth/logout').set(XHR)).status, 204);
    assert.equal((await agent.get('/api/admin/auth/profile').set(XHR)).status, 401);
  });

  it('only the owner can create admins', async () => {
    const admin = await loginAdmin('admin');
    const body = { name: 'New', email: 'new-admin@example.com', password: 'longenoughpass1' };
    assert.equal((await admin.post('/api/admin/auth/create').set(XHR).send(body)).status, 403);
    const owner = await loginAdmin('owner');
    assert.equal((await owner.post('/api/admin/auth/create').set(XHR).send(body)).status, 201);
  });
});

describe('admin orders', () => {
  it('confirms a UPI payment and walks the order to delivered', async () => {
    const orderId = await placeOrder('UPI');
    const agent = await loginAdmin();

    const verified = await agent.put(`/api/admin/orders/${orderId}/verify`).set(XHR);
    assert.equal(verified.body.paymentStatus, 'verified');
    assert.equal(verified.body.orderStatus, 'confirmed');

    for (const status of ['processing', 'shipped', 'delivered']) {
      const moved = await agent.put(`/api/admin/orders/${orderId}/status`).set(XHR).send({ orderStatus: status });
      assert.equal(moved.status, 200);
      assert.equal(moved.body.orderStatus, status);
    }
  });

  it('rejects unknown statuses', async () => {
    const orderId = await placeOrder('UPI');
    const agent = await loginAdmin();
    const response = await agent.put(`/api/admin/orders/${orderId}/status`).set(XHR).send({ orderStatus: 'teleported' });
    assert.equal(response.status, 400);
  });

  it('marks cash on delivery as paid once delivered', async () => {
    const orderId = await placeOrder('COD');
    const agent = await loginAdmin();
    const delivered = await agent.put(`/api/admin/orders/${orderId}/status`).set(XHR).send({ orderStatus: 'delivered' });
    assert.equal(delivered.body.paymentStatus, 'verified');
    const stats = await agent.get('/api/admin/orders/stats').set(XHR);
    assert.ok(stats.body.totalRevenue > 0, 'delivered COD orders count as revenue');
  });
});
