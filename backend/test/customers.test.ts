import { after, before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
// helpers must load first: it points the database at KrishiCart's _test database
import { app, bearer, loginAdmin, resetData, signUpCustomer, startTestDatabase, stopTestDatabase, withCode } from './helpers';
import { SmsService } from '../src/services/sms.service';

before(startTestDatabase);
after(stopTestDatabase);
beforeEach(resetData);

const XHR = { 'X-Requested-With': 'XMLHttpRequest' };
const signIn = (mobileNumber: string, password: string) => withCode('/api/auth/signin', { mobileNumber, password });

describe('customer password reset by the owner', () => {
  it('finds a customer by full mobile number, without the password', async () => {
    const customer = await signUpCustomer({ fullName: 'Asha' });
    const owner = await loginAdmin('owner');
    const found = await owner.get('/api/admin/customers').query({ mobile: customer.mobileNumber }).set(XHR);
    assert.equal(found.status, 200);
    assert.equal(found.body.id, customer.userId);
    assert.equal(found.body.fullName, 'Asha');
    assert.equal(found.body.orderCount, 0);
    assert.equal(found.body.password, undefined);
    assert.equal((await owner.get('/api/admin/customers').query({ mobile: '70000' }).set(XHR)).status, 400);
    assert.equal((await owner.get('/api/admin/customers').query({ mobile: '9999999999' }).set(XHR)).status, 404);
  });

  it('sets a new password that works, stops the old one and signs out every device', async () => {
    const customer = await signUpCustomer();
    const other = await signUpCustomer();
    const owner = await loginAdmin('owner');
    const reset = await owner.post(`/api/admin/customers/${customer.userId}/reset-password`).set(XHR);
    assert.equal(reset.status, 200);
    assert.match(reset.body.password, /^[a-z2-9]{10}$/);
    assert.equal(reset.headers['cache-control'], 'no-store');

    assert.equal((await request(app).get('/api/auth/profile').set(bearer(customer.token))).status, 401);
    assert.equal((await signIn(customer.mobileNumber, customer.password)).status, 401);
    assert.equal((await signIn(customer.mobileNumber, reset.body.password)).status, 200);
    assert.equal((await signIn(other.mobileNumber, other.password)).status, 200);
  });

  it('stops an SMS reset code that was still waiting', async () => {
    const customer = await signUpCustomer();
    const original = SmsService.sendResetCode;
    let code = '';
    SmsService.sendResetCode = async (_mobile, sent) => { code = sent; };
    try {
      await request(app).post('/api/auth/forgot-password').send({ mobileNumber: customer.mobileNumber });
    } finally {
      SmsService.sendResetCode = original;
    }
    assert.match(code, /^\d{6}$/);
    const owner = await loginAdmin('owner');
    await owner.post(`/api/admin/customers/${customer.userId}/reset-password`).set(XHR);
    const late = await request(app).post('/api/auth/reset-password').send({ mobileNumber: customer.mobileNumber, code, newPassword: 'another12345' });
    assert.equal(late.status, 400);
  });

  it('is for the owner only', async () => {
    const customer = await signUpCustomer();
    const url = `/api/admin/customers/${customer.userId}/reset-password`;
    const admin = await loginAdmin('admin');
    assert.equal((await admin.get('/api/admin/customers').query({ mobile: customer.mobileNumber }).set(XHR)).status, 403);
    assert.equal((await admin.post(url).set(XHR)).status, 403);
    assert.equal((await request(app).post(url).set(XHR)).status, 401);
    assert.equal((await signIn(customer.mobileNumber, customer.password)).status, 200);
  });

  it('answers 404 for a customer that does not exist', async () => {
    const owner = await loginAdmin('owner');
    for (const id of ['nope', '00000000-0000-4000-8000-000000000000']) {
      assert.equal((await owner.post(`/api/admin/customers/${id}/reset-password`).set(XHR)).status, 404);
    }
  });
});
