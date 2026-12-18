import 'reflect-metadata';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import path from 'path';
import { env } from './config/env';
import routes from './routes';

export const PRODUCT_IMPORT_PATH = '/api/admin/products/import';

// The Express app with all middleware and routes, but not listening yet: index.ts starts it on a port,
// and the tests drive it directly
export function createApp() {
  const app = express();

  // Set TRUST_PROXY=1 only when running behind a reverse proxy (e.g. nginx), so rate limits see the real client IP.
  // Without a proxy it must stay off, or a client could fake its IP in X-Forwarded-For and dodge the limits
  if (process.env.TRUST_PROXY) {
    app.set('trust proxy', Number(process.env.TRUST_PROXY));
  }

  app.use(helmet({
    // Product and category images in /uploads are shown by the app and dashboard, which run on other origins
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  }));
  app.use(cors({
    origin: env.corsOrigins,
  }));
  // The bulk product upload carries a whole sheet, so it is parsed with a larger limit in the admin routes,
  // after the admin's sign-in is checked; everything else keeps the small limit
  const smallJson = express.json({ limit: '100kb' });
  app.use((req, res, next) => (req.path === PRODUCT_IMPORT_PATH ? next() : smallJson(req, res, next)));
  app.use('/uploads', express.static(path.join(__dirname, '../uploads')));

  app.get('/', (req, res) => {
    res.json({
      message: 'KrishiCart API',
      version: '1.0.0',
      endpoints: {
        categories: '/api/categories',
        products: '/api/products',
        search: '/api/products/search?q=query',
        cart: '/api/cart/:userId',
        admin: '/api/admin',
      },
    });
  });

  app.use('/api', routes);

  return app;
}
