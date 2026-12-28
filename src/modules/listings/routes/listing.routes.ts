import { Router } from "express";
import { validate } from "../../../shared/middleware/validate.middleware.js";
import { uuidParamSchema } from "../../../shared/validation/common.schemas.js";
import { authenticate } from "../../auth/middleware/authenticate.middleware.js";
import { authorize } from "../../auth/middleware/authorize.middleware.js";
import {
  createListingSchema,
  roomUpdateParamsSchema,
  updateListingSchema,
  updateRoomTypeSchema,
  vendorListingsQuerySchema,
} from "../schemas/listing.schemas.js";
import {
  createListing,
  deleteListing,
  getListing,
  getMyListings,
  updateListing,
  updateRoomType,
} from "../controllers/listing.controller.js";

const router = Router();

router.get(
  "/me",
  authenticate,
  authorize("VENDOR"),
  validate({ query: vendorListingsQuerySchema }),
  getMyListings
);

router.post(
  "/",
  authenticate,
  authorize("VENDOR"),
  validate({ body: createListingSchema }),
  createListing
);

router.get(
  "/:id",
  validate({ params: uuidParamSchema }),
  getListing
);

router.patch(
  "/:id",
  authenticate,
  authorize("VENDOR"),
  validate({ params: uuidParamSchema, body: updateListingSchema }),
  updateListing
);

router.patch(
  "/:id/rooms/:roomId",
  authenticate,
  authorize("VENDOR"),
  validate({ params: roomUpdateParamsSchema, body: updateRoomTypeSchema }),
  updateRoomType
);

router.delete(
  "/:id",
  authenticate,
  authorize("VENDOR"),
  validate({ params: uuidParamSchema }),
  deleteListing
);

export default router;
