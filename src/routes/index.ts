import { Router } from 'express';
import { healthRouter } from '../infrastructure/health.js';
import { authRouter} from '../modules/auth/index.js'
import { vendorRouter } from '../modules/vendor/index.js';
export const router = Router();

router.use(healthRouter);
router.use(['/api/v1/auth', '/api/auth'], authRouter);
router.use(['/api/v1/vendor', '/api/vendor'], vendorRouter);
