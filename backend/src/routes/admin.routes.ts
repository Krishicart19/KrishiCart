import { Router } from 'express';
import express from 'express';
import multer from 'multer';
import path from 'path';
import { AdminAuthController } from '../controllers/admin.auth.controller';
import { AdminProductController } from '../controllers/admin.product.controller';
import { AdminCategoryController } from '../controllers/admin.category.controller';
import { AdminUploadController } from '../controllers/admin.upload.controller';
import { AdminOrderController } from '../controllers/order.controller';
import { AdminPromotionController } from '../controllers/promotion.controller';
import { AdminReviewController } from '../controllers/review.controller';
import { AdminDriverController, AdminVehicleTypeController } from '../controllers/transport.controller';
import { AdminTripController } from '../controllers/trip.controller';
import { AdminPlaceController, AdminRouteController, PlaceSearchController } from '../controllers/route.controller';
import { adminAuthMiddleware, ownerOnlyMiddleware } from '../middleware/admin.middleware';
import { adminLoginLimiter } from '../middleware/rateLimit.middleware';

const router = Router();

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const uploadDir = path.join(__dirname, '../../uploads');
    const fs = require('fs');
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, uniqueSuffix + path.extname(file.originalname));
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowedTypes = /jpeg|jpg|png|gif|webp/;
    const extname = allowedTypes.test(path.extname(file.originalname).toLowerCase());
    const mimetype = allowedTypes.test(file.mimetype);

    if (extname && mimetype) {
      cb(null, true);
    } else {
      cb(new Error('Only image files are allowed'));
    }
  },
});

// Public routes. There is no self sign-up: new admins are added by the owner through /auth/create
router.post('/auth/login', adminLoginLimiter, AdminAuthController.login);

// Protected routes
router.use(adminAuthMiddleware);

// Auth
router.get('/auth/profile', AdminAuthController.getProfile);
router.post('/auth/logout', AdminAuthController.logout);
router.get('/auth/admins', ownerOnlyMiddleware, AdminAuthController.listAdmins);
router.post('/auth/create', ownerOnlyMiddleware, AdminAuthController.createAdmin);

// Dashboard
router.get('/dashboard/stats', async (req, res) => {
  try {
    const { AdminProductService } = await import('../services/admin.product.service');
    const { AdminCategoryService } = await import('../services/admin.category.service');
    const { AppDataSource } = await import('../config/database');

    const productStats = await AdminProductService.getStats();
    const categoryStats = await AdminCategoryService.getStats();
    const totalUsers = await AppDataSource.getRepository('User').count();

    res.json({
      products: productStats,
      categories: categoryStats.totalCategories,
      users: totalUsers,
    });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch dashboard stats' });
  }
});

// Products
router.get('/products', AdminProductController.getAll);
router.get('/products/stats', AdminProductController.getStats);
router.get('/products/:id', AdminProductController.getById);
router.post('/products', AdminProductController.create);
// A whole sheet of products, so a bigger body than the 100kb allowed elsewhere (see app.ts)
router.post('/products/import', express.json({ limit: '5mb' }), AdminProductController.importRows);
router.put('/products/:id', AdminProductController.update);
router.delete('/products/:id', AdminProductController.delete);
router.patch('/products/:id/stock', AdminProductController.updateStock);

// Product Images
router.post('/products/:id/images', upload.single('image'), AdminUploadController.uploadProductImage);
router.delete('/images/:imageId', AdminUploadController.deleteProductImage);

// Categories
router.get('/categories', AdminCategoryController.getAll);
router.get('/categories/stats', AdminCategoryController.getStats);
router.get('/categories/:id', AdminCategoryController.getById);
router.post('/categories', AdminCategoryController.create);
router.put('/categories/:id', AdminCategoryController.update);
router.delete('/categories/:id', AdminCategoryController.delete);

// Category Images
router.post('/upload/category-image', upload.single('image'), AdminUploadController.uploadCategoryImage);

// Promotions (running note, sliding ads, ad grid tiles)
router.get('/promotions', AdminPromotionController.getAll);
router.post('/promotions', AdminPromotionController.create);
router.put('/promotions/:id', AdminPromotionController.update);
router.delete('/promotions/:id', AdminPromotionController.delete);
router.post('/upload/promotion-image', upload.single('image'), AdminUploadController.uploadPromotionImage);

// Orders
router.get('/orders', AdminOrderController.getAll);
router.get('/orders/stats', AdminOrderController.getStats);
router.put('/orders/:id/verify', AdminOrderController.verifyPayment);
router.put('/orders/:id/status', AdminOrderController.updateStatus);
router.put('/orders/:id/driver', AdminOrderController.assignDriver);

// Transport: vehicle types with their rates, and the shop's drivers
router.get('/vehicle-types', AdminVehicleTypeController.getAll);
router.post('/vehicle-types', AdminVehicleTypeController.create);
router.put('/vehicle-types/:id', AdminVehicleTypeController.update);
router.get('/vehicle-types/:id/fare', AdminVehicleTypeController.fare);
router.get('/drivers', AdminDriverController.getAll);
router.post('/drivers', AdminDriverController.create);
router.put('/drivers/:id', AdminDriverController.update);
router.delete('/drivers/:id', AdminDriverController.delete);
router.get('/trips', AdminTripController.getAll);
router.get('/trips/new-count', AdminTripController.countNew);
router.put('/trips/:id', AdminTripController.update);
// The shop and pickup places on the map, and the routes drivers follow (stops with a checklist, then the drop)
router.get('/places', AdminPlaceController.getAll);
router.get('/places/search', PlaceSearchController.search);
router.post('/places', AdminPlaceController.create);
router.put('/places/:id', AdminPlaceController.update);
router.delete('/places/:id', AdminPlaceController.delete);
router.get('/routes/:kind/:id', AdminRouteController.get);
router.put('/routes/:kind/:id', AdminRouteController.save);
router.post('/routes/:kind/:id/shortest', AdminRouteController.shortest);
router.put('/routes/:kind/:id/check', AdminRouteController.check);

// Reviews (moderation)
router.delete('/reviews/:id', AdminReviewController.remove);

export default router;
