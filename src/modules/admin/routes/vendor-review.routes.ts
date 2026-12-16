import { Router } from "express";
import { validate } from "../../../shared/middleware/validate.middleware.js";
import { authenticate, authorize } from "../../auth/index.js";
import { listApplicationsQuerySchema, rejectApplicationSchema } from "../schemas/vendor-review.schemas.js";
import * as vendorReviewController from "../controllers/vendor-review.controller.js";
import { rateLimit, byUserId} from "../../../shared/middleware/rate-limit.middleware.js";

const router = Router();

router.get(
    "/vendor-applications",
    authenticate,
    authorize("ADMIN"),
    rateLimit({ windowMs: 60 * 1000, max: 60, keyPrefix: "admin:queue", keyBy: byUserId }),
    validate({ query: listApplicationsQuerySchema }),
    vendorReviewController.getApplicationQueue
);

router.get(
    "/vendor-applications/:id",
    authenticate,
    authorize("ADMIN"),
    rateLimit({ windowMs: 60 * 1000, max: 60, keyPrefix: "admin:detail", keyBy: byUserId }),
    vendorReviewController.getApplicationDetail
);

router.post(
    "/vendor-applications/:id/approve",
    authenticate,
    authorize("ADMIN"),
    rateLimit({ windowMs: 60 * 1000, max: 20, keyPrefix: "admin:approve", keyBy: byUserId }),
    vendorReviewController.approveApplication
);

router.post(
    "/vendor-applications/:id/reject",
    authenticate,
    authorize("ADMIN"),
    rateLimit({ windowMs: 60 * 1000, max: 20, keyPrefix: "admin:reject", keyBy: byUserId }),
    validate({ body: rejectApplicationSchema }),
    vendorReviewController.rejectApplication
);



export default router;