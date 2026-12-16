// Imported first by every test file: points the backend at a separate "<DB_NAME>_test" database, so tests never
// touch real data, then creates and migrates that database. Each test file runs in its own process (node --test).
import dotenv from 'dotenv';

dotenv.config();
if (!process.env.DB_NAME) throw new Error('Set DB_NAME in backend/.env');
if (!process.env.DB_NAME.endsWith('_test')) process.env.DB_NAME = `${process.env.DB_NAME}_test`;
process.env.NODE_ENV = 'test';
// Whatever backend/.env says
process.env.OTP_REQUIRED = 'true';

import { Client } from 'pg';
import bcrypt from 'bcryptjs';
import request from 'supertest';
import { AppDataSource } from '../src/config/database';
import { createApp } from '../src/app';
import { SmsService } from '../src/services/sms.service';
import { STARTING_VEHICLE_TYPES } from '../src/migrations/1726600000025-CreateDriversAndVehicleTypes';
import { GeoService, MapProvider } from '../src/services/geo.service';

export const app = createApp();

// Tests never go online: by default the road map "can't be reached", so distances are a straight line × 1.4. A test can
// put its own stand-in in place; resetData puts these back
const offlineMap = {
  roadKm: async () => null,
  roadTable: async () => null,
  search: async () => [],
} satisfies Partial<typeof MapProvider>;
Object.assign(MapProvider, offlineMap);

// Sign-up and sign-in codes are kept here instead of being sent by SMS
export const loginCodes = new Map<string, string>();
SmsService.sendLoginCode = async (mobileNumber, code) => { loginCodes.set(mobileNumber, code); };

// Sign-up and sign-in take two requests: the first sends a code, the second carries it
export async function withCode(path: '/api/auth/signup' | '/api/auth/signin', body: { mobileNumber: string } & Record<string, unknown>) {
  const first = await request(app).post(path).send(body);
  if (first.status !== 202) return first;
  return request(app).post(path).send({ ...body, code: loginCodes.get(body.mobileNumber) });
}

async function createTestDatabaseIfMissing(): Promise<void> {
  const client = new Client({
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT || 5432),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: 'postgres',
  });
  await client.connect();
  try {
    const exists = await client.query('SELECT 1 FROM pg_database WHERE datname = $1', [process.env.DB_NAME]);
    // The name comes from .env, not from users; quoted as an identifier
    if (exists.rowCount === 0) await client.query(`CREATE DATABASE "${process.env.DB_NAME!.replace(/"/g, '""')}"`);
  } finally {
    await client.end();
  }
}

// Refuses to touch any database whose name doesn't end in "_test". A test file that imports the database module
// before this helper would otherwise connect to the real database, and resetData would wipe it
function assertTestDatabase(name: unknown): void {
  if (typeof name !== 'string' || !name.endsWith('_test')) {
    throw new Error(`Refusing to run tests against database "${String(name)}": only databases ending in _test may be used. Import ./helpers before anything from ../src.`);
  }
}

export async function startTestDatabase(): Promise<void> {
  assertTestDatabase(AppDataSource.options.database);
  await createTestDatabaseIfMissing();
  await AppDataSource.initialize();
  await AppDataSource.runMigrations();
}

export async function stopTestDatabase(): Promise<void> {
  if (AppDataSource.isInitialized) await AppDataSource.destroy();
}

// Customer and admin data is wiped before each test; the seeded catalogue stays, with product ratings reset
export async function resetData(): Promise<void> {
  // Checked against the live connection too, right before anything is deleted
  const [{ name }] = await AppDataSource.query('SELECT current_database() AS name');
  assertTestDatabase(name);
  await AppDataSource.query('TRUNCATE users, admins, orders, order_items, cart_items, reviews, password_resets, login_codes RESTART IDENTITY CASCADE');
  await AppDataSource.query('UPDATE products SET review_count = 0, stock = 0');
  // Trips and drivers go; vehicle types go back to the starting list and rates
  await AppDataSource.query('TRUNCATE trips, drivers, places, route_stops RESTART IDENTITY CASCADE');
  Object.assign(MapProvider, offlineMap);
  GeoService.clearCaches();
  await AppDataSource.query('DELETE FROM vehicle_types WHERE NOT (id = ANY($1))', [STARTING_VEHICLE_TYPES.map((vehicle) => vehicle.id)]);
  for (const vehicle of STARTING_VEHICLE_TYPES) {
    await AppDataSource.query(
      `UPDATE vehicle_types SET name = $2, capacity = $3, max_weight_kg = $4, base_fare = $5, base_km = $6, per_km_rate = $7, sort_order = $8, is_active = true
       WHERE id = $1`,
      [vehicle.id, vehicle.name, vehicle.capacity, vehicle.maxWeightKg, vehicle.baseFare, vehicle.baseKm, vehicle.perKmRate, vehicle.sortOrder],
    );
  }
}

let nextMobile = 7000000000;

// Signs up a new customer and returns their token, id and mobile number
export async function signUpCustomer(overrides: Partial<{ fullName: string; password: string }> = {}) {
  const mobileNumber = String(nextMobile++);
  const password = overrides.password ?? 'testpass123';
  const response = await withCode('/api/auth/signup', {
    fullName: overrides.fullName ?? 'Test Customer',
    email: `c${mobileNumber}@example.com`,
    mobileNumber,
    password,
    pinCode: '411001',
    address: 'Test street',
  });
  if (response.status !== 201) throw new Error(`Sign up failed: ${response.status} ${JSON.stringify(response.body)}`);
  return { token: response.body.token as string, userId: response.body.user.id as string, mobileNumber, password };
}

// Creates an admin directly in the database (there is no public sign-up) and returns a logged-in agent with its cookie
export async function loginAdmin(role: 'owner' | 'admin' = 'admin') {
  const email = `${role}-${Date.now()}@example.com`;
  const password = 'adminpass12345';
  await AppDataSource.query('INSERT INTO admins (name, email, password, role) VALUES ($1, $2, $3, $4)', ['Test Admin', email, await bcrypt.hash(password, 10), role]);
  const agent = request.agent(app);
  const response = await agent.post('/api/admin/auth/login').send({ email, password });
  if (response.status !== 200) throw new Error(`Admin login failed: ${response.status}`);
  return agent;
}

export async function anyProduct(): Promise<{ id: string; price: number; discount: number }> {
  const [row] = await AppDataSource.query('SELECT id, price, discount FROM products ORDER BY id LIMIT 1');
  return { id: row.id, price: Number(row.price), discount: Number(row.discount ?? 0) };
}

export const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });
