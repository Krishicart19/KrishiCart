import { after, before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
// helpers must load first: it points the database at KrishiCart's _test database
import { anyProduct, app, loginAdmin, resetData, startTestDatabase, stopTestDatabase } from './helpers';
import { AppDataSource } from '../src/config/database';

before(startTestDatabase);
after(stopTestDatabase);
// resetData keeps the catalogue, so products these tests add are removed by their own ID prefix
beforeEach(async () => {
  await resetData();
  await AppDataSource.query(`DELETE FROM products WHERE id LIKE 'imp-test-%'`);
});

const XHR = { 'X-Requested-With': 'XMLHttpRequest' };

const goodRow = {
  id: 'imp-test-cement',
  name: 'Test OPC 53 Cement',
  category: 'Cement & Work Tools',
  price: '₹1,250',
  unit: '50 kg bag',
  brand: 'TestBrand',
  discount: '5',
  stock: '20',
  imageUrl: 'https://example.com/cement.jpg',
  variants: 'Pack: 1 bag | 10 bags',
  specifications: [{ label: 'Grade', value: 'OPC 53' }, { label: 'Weight', value: '50 kg' }],
};

describe('bulk product upload', () => {
  it('only checks the rows on a dry run', async () => {
    const admin = await loginAdmin();
    const response = await admin.post('/api/admin/products/import').set(XHR).send({ rows: [goodRow], dryRun: true });
    assert.equal(response.status, 200);
    assert.equal(response.body.created, 1);
    const rows = await AppDataSource.query(`SELECT id FROM products WHERE id = 'imp-test-cement'`);
    assert.equal(rows.length, 0);
  });

  it('adds new products with brand, specifications and variants, found by category name', async () => {
    const admin = await loginAdmin();
    const response = await admin.post('/api/admin/products/import').set(XHR).send({ rows: [goodRow], dryRun: false });
    assert.equal(response.status, 200);
    assert.deepEqual([response.body.created, response.body.updated, response.body.failed], [1, 0, 0]);

    const product = (await request(app).get('/api/products/imp-test-cement')).body;
    assert.equal(product.categoryId, 'cement');
    assert.equal(Number(product.price), 1250);
    assert.equal(product.brand, 'TestBrand');
    assert.deepEqual(JSON.parse(product.specifications), goodRow.specifications);
    assert.deepEqual(JSON.parse(product.variants), { Pack: ['1 bag', '10 bags'] });

    // Customers can find it by its brand
    const search = await request(app).get('/api/products/search').query({ q: 'testbrand' });
    assert.ok(search.body.some((found: { id: string }) => found.id === 'imp-test-cement'));
  });

  it('updates only the filled-in columns of an existing product', async () => {
    const admin = await loginAdmin();
    await admin.post('/api/admin/products/import').set(XHR).send({ rows: [goodRow], dryRun: false });
    const response = await admin.post('/api/admin/products/import').set(XHR)
      .send({ rows: [{ id: 'imp-test-cement', price: '1300', stock: '' }], dryRun: false });
    assert.equal(response.body.updated, 1);
    const [row] = await AppDataSource.query(`SELECT price, stock, brand FROM products WHERE id = 'imp-test-cement'`);
    assert.equal(Number(row.price), 1300);
    assert.equal(row.stock, 20);
    assert.equal(row.brand, 'TestBrand');
  });

  it('refuses bad rows with a reason and saves the good ones', async () => {
    const admin = await loginAdmin();
    const rows = [
      goodRow,
      { id: 'imp-test-bad', name: 'Bad', category: 'No such group', price: 'abc', imageUrl: 'http://insecure.example/x.jpg' },
      { ...goodRow, name: 'Same ID again' },
      { name: 'imp test nothing else' },
    ];
    const response = await admin.post('/api/admin/products/import').set(XHR).send({ rows, dryRun: false });
    assert.equal(response.body.created, 1);
    assert.equal(response.body.failed, 3);
    const bad = response.body.results[1];
    assert.equal(bad.row, 3);
    assert.ok(bad.errors.some((error: string) => error.includes('No subcategory')));
    assert.ok(bad.errors.some((error: string) => error.includes('not a number')));
    assert.ok(bad.errors.some((error: string) => error.includes('https://')));
    assert.ok(response.body.results[2].errors[0].includes('row 2'));
    assert.ok(response.body.results[3].errors.includes('Category is missing'));
    const saved = await AppDataSource.query(`SELECT id FROM products WHERE id LIKE 'imp-test-%'`);
    assert.deepEqual(saved.map((row: { id: string }) => row.id), ['imp-test-cement']);
  });

  it('does not put products under a main heading', async () => {
    const admin = await loginAdmin();
    const response = await admin.post('/api/admin/products/import').set(XHR)
      .send({ rows: [{ ...goodRow, category: 'main-building' }], dryRun: true });
    assert.equal(response.body.failed, 1);
  });

  it('needs an admin sign-in', async () => {
    const response = await request(app).post('/api/admin/products/import').set(XHR).send({ rows: [goodRow], dryRun: false });
    assert.equal(response.status, 401);
  });

  it('accepts a sheet larger than the normal 100kb request limit', async () => {
    const admin = await loginAdmin();
    const rows = Array.from({ length: 600 }, (_, index) => ({ ...goodRow, id: `imp-test-${index}`, description: 'x'.repeat(300) }));
    const response = await admin.post('/api/admin/products/import').set(XHR).send({ rows, dryRun: true });
    assert.equal(response.status, 200);
    assert.equal(response.body.created, 600);
  });
});

describe('product brand and specifications in the dashboard', () => {
  it('saves them from the product form and refuses half-filled specifications', async () => {
    const admin = await loginAdmin();
    const product = await anyProduct();
    const saved = await admin.put(`/api/admin/products/${product.id}`).set(XHR)
      .send({ brand: ' Asian Paints ', specifications: [{ label: 'Finish', value: 'Matt' }, { label: '', value: '' }] });
    assert.equal(saved.status, 200);
    assert.equal(saved.body.brand, 'Asian Paints');
    assert.deepEqual(JSON.parse(saved.body.specifications), [{ label: 'Finish', value: 'Matt' }]);

    const refused = await admin.put(`/api/admin/products/${product.id}`).set(XHR).send({ specifications: [{ label: 'Finish', value: '' }] });
    assert.equal(refused.status, 400);
    assert.match(refused.body.error, /Finish/);

    await admin.put(`/api/admin/products/${product.id}`).set(XHR).send({ brand: '', specifications: [] });
  });
});
