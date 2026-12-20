import { Router } from "express";
import { validate } from "../../../shared/middleware/validate.middleware.js";
import { uuidParamSchema } from "../../../shared/validation/common.schemas.js";
import { authenticate } from "../../auth/middleware/authenticate.middleware.js";
import { authorize } from "../../auth/middleware/authorize.middleware.js";
import {
  advanceMilestoneSchema,
  createTrackingSchema,
  updateLocationSchema,
} from "../schemas/tracking.schemas.js";
import {
  advanceMilestone,
  createTracking,
  getTracking,
  updateLocation,
} from "../controllers/tracking.controller.js";

const router = Router();

router.post(
  "/",
  authenticate,
  authorize("VENDOR"),
  validate({ body: createTrackingSchema }),
  createTracking
);

router.get(
  "/:id",
  authenticate,
  validate({ params: uuidParamSchema }),
  getTracking
);

router.patch(
  "/:id/location",
  authenticate,
  authorize("VENDOR"),
  validate({ params: uuidParamSchema, body: updateLocationSchema }),
  updateLocation
);

router.post(
  "/:id/advance",
  authenticate,
  authorize("VENDOR"),
  validate({ params: uuidParamSchema, body: advanceMilestoneSchema }),
  advanceMilestone
);

export default router;
