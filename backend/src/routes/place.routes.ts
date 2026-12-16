import { Router } from 'express';
import { PlaceSearchController } from '../controllers/route.controller';
import { authMiddleware } from '../middleware/auth.middleware';
import { mapLimiter } from '../middleware/rateLimit.middleware';

const router = Router();

// Signed-in customers: find a place to pin it as a pickup, drop or delivery location
router.get('/search', authMiddleware, mapLimiter, PlaceSearchController.search);

export default router;
