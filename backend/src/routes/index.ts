import { Router } from 'express';
import categoryRoutes from './category.routes';
import productRoutes from './product.routes';
import cartRoutes from './cart.routes';
import authRoutes from './auth.routes';
import adminRoutes from './admin.routes';
import orderRoutes from './order.routes';
import promotionRoutes from './promotion.routes';
import voiceRoutes from './voice.routes';
import vehicleRoutes from './vehicle.routes';
import tripRoutes from './trip.routes';
import placeRoutes from './place.routes';

const router = Router();

router.use('/auth', authRoutes);
router.use('/categories', categoryRoutes);
router.use('/products', productRoutes);
router.use('/cart', cartRoutes);
router.use('/orders', orderRoutes);
router.use('/promotions', promotionRoutes);
router.use('/voice', voiceRoutes);
router.use('/vehicle-types', vehicleRoutes);
router.use('/trips', tripRoutes);
router.use('/places', placeRoutes);
router.use('/admin', adminRoutes);

export default router;
