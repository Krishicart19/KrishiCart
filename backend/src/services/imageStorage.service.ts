import { randomUUID } from 'crypto';
import { PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import sharp, { type ResizeOptions } from 'sharp';

// Shrinks uploaded pictures and keeps them in a Cloudflare R2 bucket. Needs these in backend/.env:
//   R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY - from an R2 API token with "Object Read & Write"
//   R2_BUCKET     - the bucket's name
//   R2_PUBLIC_URL - the bucket's public address: a custom domain, or its r2.dev address while testing

export class ImageStorageNotConfiguredError extends Error {}
export class InvalidImageError extends Error {}

export type ImageKind = 'products' | 'promotions' | 'categories';

const SIZES: Record<ImageKind, ResizeOptions> = {
  products: { width: 800, height: 800, fit: 'inside', withoutEnlargement: true },
  // Wide banner for sliding ads: scaled down, never cropped
  promotions: { width: 1200, withoutEnlargement: true },
  categories: { width: 400, height: 400, fit: 'cover' },
};

function settings() {
  const names = ['R2_ACCOUNT_ID', 'R2_ACCESS_KEY_ID', 'R2_SECRET_ACCESS_KEY', 'R2_BUCKET', 'R2_PUBLIC_URL'] as const;
  const missing = names.filter((name) => !process.env[name]?.trim());
  if (missing.length > 0) {
    throw new ImageStorageNotConfiguredError(`Image storage is not set up yet. Missing in backend/.env: ${missing.join(', ')}`);
  }
  const [accountId, accessKeyId, secretAccessKey, bucket, publicUrl] = names.map((name) => process.env[name]!.trim());
  return { accountId, accessKeyId, secretAccessKey, bucket, publicUrl: publicUrl.replace(/\/+$/, '') };
}

type Settings = ReturnType<typeof settings>;

let client: S3Client | undefined;

// The part that goes online, kept apart so tests can put a stand-in in its place
export const ImageBucket = {
  async put(config: Settings, key: string, body: Buffer): Promise<void> {
    client ??= new S3Client({
      region: 'auto',
      endpoint: `https://${config.accountId}.r2.cloudflarestorage.com`,
      credentials: { accessKeyId: config.accessKeyId, secretAccessKey: config.secretAccessKey },
      requestChecksumCalculation: 'WHEN_REQUIRED',
      responseChecksumValidation: 'WHEN_REQUIRED',
    });
    await client.send(new PutObjectCommand({
      Bucket: config.bucket,
      Key: key,
      Body: body,
      ContentType: 'image/webp',
      // Every upload gets a new name, so phones can keep a picture for good
      CacheControl: 'public, max-age=31536000, immutable',
    }));
  },
};

export const ImageStorageService = {
  // Returns the picture's public address
  async store(kind: ImageKind, original: Buffer): Promise<string> {
    const config = settings();

    let webp: Buffer;
    try {
      // autoOrient: phone photos carry their rotation in metadata, which is dropped here
      webp = await sharp(original).autoOrient().resize(SIZES[kind]).webp({ quality: 80 }).toBuffer();
    } catch {
      throw new InvalidImageError('This file is not a picture that can be read. Use a JPG, PNG, GIF or WEBP.');
    }

    const key = `${kind}/${randomUUID()}.webp`;
    await ImageBucket.put(config, key, webp);
    return `${config.publicUrl}/${key}`;
  },
};
