import { after, afterEach, before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
// helpers must load first: it points the database at KrishiCart's _test database
import { anyProduct, loginAdmin, resetData, startTestDatabase, stopTestDatabase } from './helpers';
import { AppDataSource } from '../src/config/database';
import { ImageBucket } from '../src/services/imageStorage.service';

const XHR = { 'X-Requested-With': 'XMLHttpRequest' };
const R2 = {
  R2_ACCOUNT_ID: 'account',
  R2_ACCESS_KEY_ID: 'key',
  R2_SECRET_ACCESS_KEY: 'secret',
  R2_BUCKET: 'bucket',
  R2_PUBLIC_URL: 'https://images.example.com/',
};

// Nothing is sent to Cloudflare: uploads land here
let stored: { key: string; body: Buffer }[] = [];
ImageBucket.put = async (_config, key, body) => { stored.push({ key, body }); };

const picture = (width: number, height: number) =>
  sharp({ create: { width, height, channels: 3, background: '#1B7F3A' } }).jpeg().toBuffer();

before(startTestDatabase);
after(stopTestDatabase);
beforeEach(async () => {
  await resetData();
  stored = [];
  Object.assign(process.env, R2);
});
afterEach(() => AppDataSource.query(`DELETE FROM product_images WHERE image_url LIKE 'https://images.example.com/%'`));

describe('picture uploads', () => {
  it('shrinks a product photo to WebP, stores it and saves its public address', async () => {
    const admin = await loginAdmin();
    const { id } = await anyProduct();
    const response = await admin.post(`/api/admin/products/${id}/images`).set(XHR)
      .field('isPrimary', 'true').attach('image', await picture(1600, 1200), 'photo.jpg');
    assert.equal(response.status, 201);
    assert.equal(stored.length, 1);
    assert.match(stored[0].key, /^products\/[0-9a-f-]+\.webp$/);
    assert.equal(response.body.image.imageUrl, `https://images.example.com/${stored[0].key}`);
    assert.equal(response.body.image.isPrimary, true);
    const saved = await sharp(stored[0].body).metadata();
    assert.deepEqual([saved.format, saved.width, saved.height], ['webp', 800, 600]);
  });

  it('keeps the shape of ad banners and crops category pictures square', async () => {
    const admin = await loginAdmin();
    for (const kind of ['promotion', 'category']) {
      const response = await admin.post(`/api/admin/upload/${kind}-image`).set(XHR).attach('image', await picture(2400, 1000), 'a.jpg');
      assert.equal(response.status, 201);
      assert.equal(response.body.url, `https://images.example.com/${stored.at(-1)!.key}`);
    }
    const sizes = await Promise.all(stored.map(async ({ body }) => {
      const { width, height } = await sharp(body).metadata();
      return [width, height];
    }));
    assert.deepEqual(sizes, [[1200, 500], [400, 400]]);
  });

  it('refuses a file that only pretends to be a picture', async () => {
    const admin = await loginAdmin();
    const response = await admin.post('/api/admin/upload/promotion-image').set(XHR).attach('image', Buffer.from('not a picture'), 'a.jpg');
    assert.equal(response.status, 400);
    assert.equal(stored.length, 0);
  });

  it('says which settings are missing', async () => {
    delete process.env.R2_BUCKET;
    const admin = await loginAdmin();
    const response = await admin.post('/api/admin/upload/promotion-image').set(XHR).attach('image', await picture(10, 10), 'a.jpg');
    assert.equal(response.status, 503);
    assert.match(response.body.error, /R2_BUCKET/);
  });
});
