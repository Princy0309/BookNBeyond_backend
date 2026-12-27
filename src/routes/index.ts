import { Router } from 'express';
import { healthRouter } from '../infrastructure/health.js';
import { authRouter} from '../modules/auth/index.js'
import { vendorRouter } from '../modules/vendor/index.js';
import { adminRouter } from '../modules/admin/index.js';
import { listingsRouter } from '../modules/listings/index.js';
import { availabilityRouter } from '../modules/availability/index.js';
import { searchRouter } from '../modules/search/index.js';
import { trackingRouter } from '../modules/tracking/index.js';
import { itinerariesRouter } from '../modules/itineraries/index.js';
import { docsRouter } from '../docs/swagger.routes.js';
export const router = Router();

router.use(healthRouter);
router.use(['/api/v1/docs', '/api/docs'], docsRouter);
router.use(['/api/v1/auth', '/api/auth', '/api/v1/api/auth'], authRouter);
router.use(['/api/v1/vendor', '/api/vendor'], vendorRouter);
router.use(['/api/v1/admin', '/api/admin'], adminRouter);
router.use(['/api/v1/listings', '/api/listings'], listingsRouter);
router.use(['/api/v1/listings', '/api/listings'], availabilityRouter);
router.use(['/api/v1/search', '/api/search'], searchRouter);
router.use(['/api/v1/tracking', '/api/tracking'], trackingRouter);
router.use(['/api/v1/itineraries', '/api/itineraries'], itinerariesRouter);
