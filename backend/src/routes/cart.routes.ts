import { Router } from 'express';
import { CartController } from '../controllers/cart.controller';
import { authMiddleware, sameUserMiddleware } from '../middleware/auth.middleware';

const router = Router();

// A signed-in customer can only read and change their own cart
router.use('/:userId', authMiddleware, sameUserMiddleware);

router.get('/:userId', CartController.getCart);
router.post('/:userId/items', CartController.addItem);
router.put('/:userId/items/:productId', CartController.updateQuantity);
router.delete('/:userId/items/:productId', CartController.removeItem);
router.delete('/:userId', CartController.clearCart);

export default router;
