import { Router } from "express";
import { rateLimit } from "../../../shared/middleware/rate-limit.middleware.js";
import { validate } from "../../../shared/middleware/validate.middleware.js";
import { uuidParamSchema } from "../../../shared/validation/common.schemas.js";
import { getAvailability } from "../controllers/availability.controller.js";
import { availabilityQuerySchema } from "../schemas/availability.schemas.js";

const router = Router();

router.get(
    "/:id/availability",
    rateLimit({ windowMs: 60_000, max: 120, keyPrefix: "availability" }),
    validate({ params: uuidParamSchema, query: availabilityQuerySchema }),
    getAvailability
);

export default router;