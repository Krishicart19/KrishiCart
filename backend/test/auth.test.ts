import { after, before, beforeEach, describe, it, mock } from 'node:test';
import assert from 'node:assert/strict';
import { app, bearer, loginCodes, resetData, signUpCustomer, startTestDatabase, stopTestDatabase, withCode } from './helpers';
import request from 'supertest';
import { SmsService } from '../src/services/sms.service';

before(startTestDatabase);
after(stopTestDatabase);
beforeEach(resetData);

describe('sign up and sign in', () => {
  it('creates an account and signs in with the mobile number', async () => {
    const customer = await signUpCustomer();
    const signIn = await withCode('/api/auth/signin', { mobileNumber: customer.mobileNumber, password: customer.password });
    assert.equal(signIn.status, 200);
    assert.ok(signIn.body.token);
    assert.equal(signIn.body.user.password, undefined, 'the password hash is never sent');
  });

  it('rejects a wrong password', async () => {
    const customer = await signUpCustomer();
    const signIn = await withCode('/api/auth/signin', { mobileNumber: customer.mobileNumber, password: 'not-the-password' });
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
    const signIn = await withCode('/api/auth/signin', { mobileNumber: customer.mobileNumber, password: customer.password });
    assert.equal(signIn.status, 200);
  });
});

describe('sign-up and sign-in codes', () => {
  const details = { fullName: 'New', email: 'new@example.com', mobileNumber: '7888888888', password: 'testpass123', pinCode: '411001', address: 'Street' };
  const other = (code: string) => (code === '000000' ? '111111' : '000000');

  it('creates no account and gives no token before the code is entered', async () => {
    const first = await request(app).post('/api/auth/signup').send(details);
    assert.equal(first.status, 202);
    assert.equal(first.body.token, undefined);
    assert.equal(first.body.codeRequired, true);
    assert.doesNotMatch(JSON.stringify(first.body), new RegExp(loginCodes.get(details.mobileNumber)!), 'the code is only in the SMS');

    const wrong = await request(app).post('/api/auth/signup').send({ ...details, code: other(loginCodes.get(details.mobileNumber)!) });
    assert.equal(wrong.status, 400);
    assert.equal((await request(app).post('/api/auth/signin').send(details)).status, 401, 'there is no account yet');

    const right = await request(app).post('/api/auth/signup').send({ ...details, code: loginCodes.get(details.mobileNumber) });
    assert.equal(right.status, 201);
    assert.ok(right.body.token);
  });

  it('signs in only with both the password and the code, and takes a code once', async () => {
    const { mobileNumber, password } = await signUpCustomer();
    const signIn = (body: object) => request(app).post('/api/auth/signin').send({ mobileNumber, password, ...body });

    const first = await signIn({});
    assert.equal(first.status, 202);
    assert.equal(first.body.token, undefined);
    const code = loginCodes.get(mobileNumber)!;
    assert.equal((await signIn({ code, password: 'not-the-password' })).status, 401);
    assert.equal((await signIn({ code: other(code) })).status, 401);
    assert.equal((await signIn({ code: 'abc' })).status, 400);
    assert.equal((await signIn({ code })).status, 200);
    assert.equal((await signIn({ code })).status, 401, 'a code works only once');
  });

  it('sends no code for a wrong password', async () => {
    const { mobileNumber } = await signUpCustomer();
    loginCodes.clear();
    assert.equal((await request(app).post('/api/auth/signin').send({ mobileNumber, password: 'not-the-password' })).status, 401);
    assert.equal(loginCodes.size, 0);
  });

  it('a new code retires the old one, and a sign-up code is no sign-in code', async () => {
    const { mobileNumber, password } = await signUpCustomer();
    const signUpCode = loginCodes.get(mobileNumber)!;
    await request(app).post('/api/auth/signin').send({ mobileNumber, password });
    const old = loginCodes.get(mobileNumber)!;
    await request(app).post('/api/auth/signin').send({ mobileNumber, password });
    const newest = loginCodes.get(mobileNumber)!;
    for (const code of [signUpCode, old]) {
      if (code !== newest) assert.equal((await request(app).post('/api/auth/signin').send({ mobileNumber, password, code })).status, 401);
    }
    assert.equal((await request(app).post('/api/auth/signin').send({ mobileNumber, password, code: newest })).status, 200);
  });

  it('locks a code after 5 wrong guesses, also when they come at once', async () => {
    const { mobileNumber, password } = await signUpCustomer();
    await request(app).post('/api/auth/signin').send({ mobileNumber, password });
    const code = loginCodes.get(mobileNumber)!;
    await Promise.all(Array.from({ length: 6 }, () => request(app).post('/api/auth/signin').send({ mobileNumber, password, code: other(code) })));
    assert.equal((await request(app).post('/api/auth/signin').send({ mobileNumber, password, code })).status, 401);
  });

  it('needs no code unless OTP_REQUIRED is true, but still the password', async () => {
    delete process.env.OTP_REQUIRED;
    try {
      const created = await request(app).post('/api/auth/signup').send(details);
      assert.equal(created.status, 201);
      const { mobileNumber, password } = details;
      assert.equal((await request(app).post('/api/auth/signin').send({ mobileNumber, password })).status, 200);
      assert.equal((await request(app).post('/api/auth/signin').send({ mobileNumber, password: 'not-the-password' })).status, 401);
    } finally {
      process.env.OTP_REQUIRED = 'true';
    }
  });

  it('does not change the mobile number through the profile', async () => {
    const customer = await signUpCustomer();
    const edit = await request(app).put('/api/auth/profile').set(bearer(customer.token)).send({ mobileNumber: '7000000001', fullName: 'Renamed' });
    assert.equal(edit.status, 200);
    assert.equal(edit.body.mobileNumber, customer.mobileNumber);
  });
});

describe('password reset options', () => {
  it('offers SMS only when a provider has all its keys', async () => {
    const names = ['SMS_PROVIDER', 'MSG91_AUTH_KEY', 'MSG91_TEMPLATE_ID'];
    const saved = names.map((name) => process.env[name]);
    const offered = async (...values: string[]) => {
      names.forEach((name, index) => { process.env[name] = values[index]; });
      return (await request(app).get('/api/auth/reset-options')).body.sms;
    };
    try {
      assert.equal(await offered('console', '', ''), false);
      assert.equal(await offered('msg91', 'key', ''), false);
      assert.equal(await offered('msg91', 'key', 'template'), true);
    } finally {
      names.forEach((name, index) => {
        if (saved[index] === undefined) delete process.env[name];
        else process.env[name] = saved[index];
      });
    }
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
    const signIn = await withCode('/api/auth/signin', { mobileNumber: customer.mobileNumber, password: 'resetpass123' });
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
