import { Router } from 'express';
import { TripController } from '../controllers/trip.controller';
import { authMiddleware } from '../middleware/auth.middleware';
import { tripBookingLimiter } from '../middleware/rateLimit.middleware';

const router = Router();

// NammaGadi: a signed-in customer's own vehicle bookings
router.use(authMiddleware);

router.get('/', TripController.mine);
router.post('/', tripBookingLimiter, TripController.book);
router.put('/:id/cancel', TripController.cancel);

export default router;
