import { Router } from "express";
import { validate } from "../../../shared/middleware/validate.middleware.js";
import { authenticate, authorize } from "../../auth/index.js";
import {
  completeVendorBooking,
  listVendorBookings,
} from "../controllers/vendor-bookings.controller.js";
import {
  legIdParamSchema,
  vendorBookingsQuerySchema,
} from "../schemas/vendor-bookings.schemas.js";

const router = Router();

router.get(
  "/bookings",
  authenticate,
  authorize("VENDOR"),
  validate({ query: vendorBookingsQuerySchema }),
  listVendorBookings
);

router.post(
  "/bookings/:legId/complete",
  authenticate,
  authorize("VENDOR"),
  validate({ params: legIdParamSchema }),
  completeVendorBooking
);

export default router;
