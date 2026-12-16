import { Router } from "express";
import { validate } from "../../../shared/middleware/validate.middleware.js";
import { authenticate } from "../../auth/middleware/authenticate.middleware.js";
import { uploadDocument } from "../middleware/upload.middleware.js";
import { applyVendorApplicationSchema } from "../schemas/vendor-application.schemas.js";
import { applyVendorApplication } from "../controllers/vendor-application.controller.js";

const router = Router();

router.post(
    "/applications",
    authenticate,
    uploadDocument,
    validate({ body: applyVendorApplicationSchema }),
    applyVendorApplication
);

export default router;