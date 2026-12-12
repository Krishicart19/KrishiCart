import { after, before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { anyProduct, app, bearer, resetData, signUpCustomer, startTestDatabase, stopTestDatabase } from './helpers';

before(startTestDatabase);
after(stopTestDatabase);
beforeEach(resetData);

const orderBody = (productId: string, quantity: number, extra: Record<string, unknown> = {}) => ({
  userName: 'Test Customer',
  userMobile: '7000000000',
  deliveryAddress: 'Test street',
  pinCode: '411001',
  paymentMethod: 'COD',
  items: [{ productId, quantity }],
  ...extra,
});

describe('cart', () => {
  it("cannot read or change someone else's cart", async () => {
    const owner = await signUpCustomer();
    const other = await signUpCustomer();
    assert.equal((await request(app).get(`/api/cart/${owner.userId}`).set(bearer(other.token))).status, 403);
    assert.equal((await request(app).get(`/api/cart/${owner.userId}`)).status, 401);
  });

  it('only accepts whole quantities from 1 to 1000', async () => {
    const customer = await signUpCustomer();
    const product = await anyProduct();
    for (const quantity of [-5, 0, 1.5, '3', 5000]) {
      const response = await request(app).post(`/api/cart/${customer.userId}/items`).set(bearer(customer.token)).send({ productId: product.id, quantity });
      assert.equal(response.status, 400, `quantity ${JSON.stringify(quantity)} should be rejected`);
    }
    const ok = await request(app).post(`/api/cart/${customer.userId}/items`).set(bearer(customer.token)).send({ productId: product.id, quantity: 2 });
    assert.equal(ok.status, 201);
  });
});

describe('orders', () => {
  it('prices the order on the server, ignoring any price sent by the app', async () => {
    const customer = await signUpCustomer();
    const product = await anyProduct();
    const response = await request(app).post('/api/orders').set(bearer(customer.token))
      .send(orderBody(product.id, 3, { totalAmount: 1, items: [{ productId: product.id, quantity: 3, price: 1 }] }));
    assert.equal(response.status, 201);

    const unitPrice = product.discount > 0 ? Math.round(product.price * (1 - product.discount / 100)) : product.price;
    assert.equal(Number(response.body.order.totalAmount), unitPrice * 3);
  });

  it('rejects silly quantities', async () => {
    const customer = await signUpCustomer();
    const product = await anyProduct();
    const response = await request(app).post('/api/orders').set(bearer(customer.token)).send(orderBody(product.id, -2));
    assert.equal(response.status, 400);
  });

  it("hides other customers' orders", async () => {
    const owner = await signUpCustomer();
    const other = await signUpCustomer();
    const product = await anyProduct();
    const created = await request(app).post('/api/orders').set(bearer(owner.token)).send(orderBody(product.id, 1));
    const orderId = created.body.order.id;
    assert.equal((await request(app).get(`/api/orders/${orderId}`).set(bearer(other.token))).status, 404);
    assert.equal((await request(app).get(`/api/orders/user/${owner.userId}`).set(bearer(other.token))).status, 403);
    assert.equal((await request(app).get(`/api/orders/${orderId}`).set(bearer(owner.token))).status, 200);
  });
});

describe('reviews', () => {
  it('can only be written after ordering the product, and update its rating', async () => {
    const customer = await signUpCustomer({ fullName: 'Reviewer' });
    const product = await anyProduct();

    const tooEarly = await request(app).post(`/api/products/${product.id}/reviews`).set(bearer(customer.token)).send({ rating: 5 });
    assert.equal(tooEarly.status, 400);

    await request(app).post('/api/orders').set(bearer(customer.token)).send(orderBody(product.id, 1));
    assert.equal((await request(app).post(`/api/products/${product.id}/reviews`).set(bearer(customer.token)).send({ rating: 9 })).status, 400);

    const saved = await request(app).post(`/api/products/${product.id}/reviews`).set(bearer(customer.token)).send({ rating: 4, comment: '  Works well  ' });
    assert.equal(saved.status, 200);
    assert.equal(saved.body.comment, 'Works well');

    const list = await request(app).get(`/api/products/${product.id}/reviews`);
    assert.deepEqual(list.body.summary, { average: 4, count: 1, distribution: { 1: 0, 2: 0, 3: 0, 4: 1, 5: 0 } });
    assert.equal(list.body.reviews[0].userName, 'Reviewer');
    assert.equal(list.body.reviews[0].userId, undefined, "the reviewer's account id isn't public");

    const productNow = await request(app).get(`/api/products/${product.id}`);
    assert.equal(Number(productNow.body.rating), 4);
    assert.equal(productNow.body.reviewCount, 1);
  });

  it('keeps one review per customer, which they can edit', async () => {
    const customer = await signUpCustomer();
    const product = await anyProduct();
    await request(app).post('/api/orders').set(bearer(customer.token)).send(orderBody(product.id, 1));
    await request(app).post(`/api/products/${product.id}/reviews`).set(bearer(customer.token)).send({ rating: 5 });
    await request(app).post(`/api/products/${product.id}/reviews`).set(bearer(customer.token)).send({ rating: 2 });
    const list = await request(app).get(`/api/products/${product.id}/reviews`);
    assert.equal(list.body.summary.count, 1);
    assert.equal(list.body.summary.average, 2);
  });
});
