import { Router } from 'express';
import { VehicleTypeController } from '../controllers/transport.controller';

const router = Router();

// Public: vehicles customers can book, with their rates (the NammaGadi tab)
router.get('/', VehicleTypeController.getForApp);

export default router;
