import { Router } from "express";
import { validate } from "../../../shared/middleware/validate.middleware.js";
import { authenticate, authorize } from "../../auth/index.js";
import { rateLimit, byUserId, byIp } from "../../../shared/middleware/rate-limit.middleware.js";
import { setVendorPayoutSchema } from "../schemas/vendor-payout.schemas.js";
import * as vendorPayoutController from "../controllers/vendor-payout.controller.js";

const router = Router();

router.get(
    "/payout",
    authenticate,
    authorize("VENDOR"),
    vendorPayoutController.getPayoutAccountHandler
);

router.post(
    "/payout/otp",
    authenticate,
    authorize("VENDOR"),
    rateLimit({ windowMs: 30 * 1000, max: 1, keyPrefix: "vendor:payout:otp:cooldown", keyBy: byUserId }),
    rateLimit({ windowMs: 10 * 60 * 1000, max: 5, keyPrefix: "vendor:payout:otp:ip", keyBy: byIp }),
    vendorPayoutController.requestPayoutOtpHandler
);

router.put(
    "/payout",
    authenticate,
    authorize("VENDOR"),
    rateLimit({ windowMs: 60 * 60 * 1000, max: 10, keyPrefix: "vendor:payout:set", keyBy: byUserId }),
    validate({ body: setVendorPayoutSchema }),
    vendorPayoutController.setPayoutAccountHandler
);

export default router;