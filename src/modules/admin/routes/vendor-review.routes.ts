import { Router } from "express";
import { validate } from "../../../shared/middleware/validate.middleware.js";
import { authenticate, authorize } from "../../auth/index.js";
import { listApplicationsQuerySchema, rejectApplicationSchema } from "../schemas/vendor-review.schemas.js";
import * as vendorReviewController from "../controllers/vendor-review.controller.js";

const router = Router();

router.get(
    "/vendor-applications",
    authenticate,
    authorize("ADMIN"),
    validate({ query: listApplicationsQuerySchema }),
    vendorReviewController.getApplicationQueue
);

router.get(
    "/vendor-applications/:id",
    authenticate,
    authorize("ADMIN"),
    vendorReviewController.getApplicationDetail
);

router.post(
    "/vendor-applications/:id/approve",
    authenticate,
    authorize("ADMIN"),
    vendorReviewController.approveApplication
);

router.post(
    "/vendor-applications/:id/reject",
    authenticate,
    authorize("ADMIN"),
    validate({ body: rejectApplicationSchema }),
    vendorReviewController.rejectApplication
);

export default router;