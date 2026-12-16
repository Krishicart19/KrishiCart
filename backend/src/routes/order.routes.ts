import { Router } from 'express';
import { OrderController } from '../controllers/order.controller';
import { authMiddleware, sameUserMiddleware } from '../middleware/auth.middleware';
import { mapLimiter } from '../middleware/rateLimit.middleware';

const router = Router();

// Get UPI configuration
router.get('/upi-config', OrderController.getUPIConfig);

// Everything below needs a signed-in customer, and only ever touches that customer's own orders
router.use(authMiddleware);

// Create new order
router.post('/', OrderController.create);

// How far the pinned delivery location is from the shop, for the delivery charge at checkout
router.post('/delivery-quote', mapLimiter, OrderController.deliveryQuote);

// Whether the first-order coupon can still be used (before /:id, so it is not read as an order id)
router.get('/coupon/first-order', OrderController.getFirstOrderCoupon);

// Get orders by user ID
router.get('/user/:userId', sameUserMiddleware, OrderController.getByUser);

// Get saved addresses for a user
router.get('/addresses/:userId', sameUserMiddleware, OrderController.getSavedAddresses);

// Get order by ID
router.get('/:id', OrderController.getById);

// Mark payment as submitted (customer clicked pay)
router.put('/:id/payment-submitted', OrderController.markPaymentSubmitted);

export default router;
