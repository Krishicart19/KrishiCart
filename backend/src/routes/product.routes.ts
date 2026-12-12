import { Router } from 'express';
import { ProductController } from '../controllers/product.controller';
import { ReviewController } from '../controllers/review.controller';
import { authMiddleware } from '../middleware/auth.middleware';
import { reviewLimiter } from '../middleware/rateLimit.middleware';

const router = Router();

router.get('/search', ProductController.search);
router.get('/best-sellers', ProductController.getBestSellers);
router.get('/', ProductController.getAll);
router.get('/:id', ProductController.getById);

// Reviews: anyone can read them; a signed-in customer who ordered the product can write one
router.get('/:id/reviews', ReviewController.list);
router.get('/:id/reviews/me', authMiddleware, ReviewController.mine);
router.post('/:id/reviews', reviewLimiter, authMiddleware, ReviewController.save);
// Read-only: products are created, edited and deleted only through the signed-in /api/admin routes

export default router;
