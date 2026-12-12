import { after, before, beforeEach, describe, it, mock } from 'node:test';
import assert from 'node:assert/strict';
import { app, bearer, resetData, signUpCustomer, startTestDatabase, stopTestDatabase } from './helpers';
import request from 'supertest';
import { SmsService } from '../src/services/sms.service';

before(startTestDatabase);
after(stopTestDatabase);
beforeEach(resetData);

describe('sign up and sign in', () => {
  it('creates an account and signs in with the mobile number', async () => {
    const customer = await signUpCustomer();
    const signIn = await request(app).post('/api/auth/signin').send({ mobileNumber: customer.mobileNumber, password: customer.password });
    assert.equal(signIn.status, 200);
    assert.ok(signIn.body.token);
    assert.equal(signIn.body.user.password, undefined, 'the password hash is never sent');
  });

  it('rejects a wrong password', async () => {
    const customer = await signUpCustomer();
    const signIn = await request(app).post('/api/auth/signin').send({ mobileNumber: customer.mobileNumber, password: 'not-the-password' });
    assert.equal(signIn.status, 401);
  });

  it('rejects passwords shorter than 8 characters', async () => {
    const response = await request(app).post('/api/auth/signup').send({
      fullName: 'Short', email: 'short@example.com', mobileNumber: '7999999999', password: 'abc123', pinCode: '1', address: 'x',
    });
    assert.equal(response.status, 400);
  });

  it('does not allow two accounts with the same mobile number', async () => {
    const customer = await signUpCustomer();
    const response = await request(app).post('/api/auth/signup').send({
      fullName: 'Copy', email: 'copy@example.com', mobileNumber: customer.mobileNumber, password: 'testpass123', pinCode: '1', address: 'x',
    });
    assert.equal(response.status, 400);
    assert.match(response.body.error, /Mobile number already registered/);
  });

  it('keeps a password working after other profile edits (no double hashing)', async () => {
    const customer = await signUpCustomer();
    const edit = await request(app).put('/api/auth/profile').set(bearer(customer.token)).send({ fullName: 'Renamed' });
    assert.equal(edit.status, 200);
    const signIn = await request(app).post('/api/auth/signin').send({ mobileNumber: customer.mobileNumber, password: customer.password });
    assert.equal(signIn.status, 200);
  });
});

describe('changing the password', () => {
  it('needs the current password', async () => {
    const customer = await signUpCustomer();
    const response = await request(app).put('/api/auth/profile').set(bearer(customer.token)).send({ password: 'brandnew123' });
    assert.equal(response.status, 400);
  });

  it('signs out other devices and returns a fresh token', async () => {
    const customer = await signUpCustomer();
    const change = await request(app).put('/api/auth/profile').set(bearer(customer.token))
      .send({ password: 'brandnew123', currentPassword: customer.password });
    assert.equal(change.status, 200);
    assert.ok(change.body.token);

    assert.equal((await request(app).get('/api/auth/profile').set(bearer(customer.token))).status, 401, 'old token revoked');
    assert.equal((await request(app).get('/api/auth/profile').set(bearer(change.body.token))).status, 200, 'new token works');
  });

  it('sign out everywhere revokes the current token', async () => {
    const customer = await signUpCustomer();
    assert.equal((await request(app).post('/api/auth/signout-all').set(bearer(customer.token))).status, 204);
    assert.equal((await request(app).get('/api/auth/profile').set(bearer(customer.token))).status, 401);
  });
});

describe('forgot password', () => {
  // Captures the code instead of sending an SMS
  const sentCodes: string[] = [];
  before(() => {
    mock.method(SmsService, 'sendResetCode', async (_mobile: string, code: string) => { sentCodes.push(code); });
  });

  it('answers the same for unknown numbers, without sending anything', async () => {
    const response = await request(app).post('/api/auth/forgot-password').send({ mobileNumber: '7123456789' });
    assert.equal(response.status, 200);
    assert.match(response.body.message, /If this number has a KrishiCart account/);
  });

  it('resets the password with the texted code, once', async () => {
    const customer = await signUpCustomer();
    await request(app).post('/api/auth/forgot-password').send({ mobileNumber: customer.mobileNumber });
    const code = sentCodes.at(-1)!;
    assert.match(code, /^\d{6}$/);

    const wrong = await request(app).post('/api/auth/reset-password').send({ mobileNumber: customer.mobileNumber, code: code === '000000' ? '111111' : '000000', newPassword: 'resetpass123' });
    assert.equal(wrong.status, 400);

    const reset = await request(app).post('/api/auth/reset-password').send({ mobileNumber: customer.mobileNumber, code, newPassword: 'resetpass123' });
    assert.equal(reset.status, 200);

    const again = await request(app).post('/api/auth/reset-password').send({ mobileNumber: customer.mobileNumber, code, newPassword: 'another1234' });
    assert.equal(again.status, 400, 'a code works only once');

    assert.equal((await request(app).get('/api/auth/profile').set(bearer(customer.token))).status, 401, 'existing sessions are signed out');
    const signIn = await request(app).post('/api/auth/signin').send({ mobileNumber: customer.mobileNumber, password: 'resetpass123' });
    assert.equal(signIn.status, 200);
  });

  it('locks a code after 5 wrong guesses', async () => {
    const customer = await signUpCustomer();
    await request(app).post('/api/auth/forgot-password').send({ mobileNumber: customer.mobileNumber });
    const code = sentCodes.at(-1)!;
    const wrongCode = code === '000000' ? '111111' : '000000';
    for (let i = 0; i < 5; i++) {
      await request(app).post('/api/auth/reset-password').send({ mobileNumber: customer.mobileNumber, code: wrongCode, newPassword: 'guessing123' });
    }
    const right = await request(app).post('/api/auth/reset-password').send({ mobileNumber: customer.mobileNumber, code, newPassword: 'resetpass123' });
    assert.equal(right.status, 400);
  });
});
