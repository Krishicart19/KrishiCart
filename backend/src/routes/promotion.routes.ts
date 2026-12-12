import { Router } from 'express';
import { PromotionController } from '../controllers/promotion.controller';

const router = Router();

router.get('/', PromotionController.getForApp);

export default router;
