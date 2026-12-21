import { Router } from "express";
import { validate } from "../../../shared/middleware/validate.middleware.js";
import { uuidParamSchema } from "../../../shared/validation/common.schemas.js";
import { authenticate } from "../../auth/middleware/authenticate.middleware.js";
import {
  confirmItinerarySchema,
  createItinerarySchema,
  failLegSchema,
  itineraryLegParamsSchema,
  listItinerariesQuerySchema,
  swapLegSchema,
} from "../schemas/itinerary.schemas.js";
import {
  cancelLeg,
  confirmItinerary,
  createItinerary,
  failLeg,
  getItinerary,
  listItineraries,
  swapLeg,
} from "../controllers/itinerary.controller.js";

const router = Router();

router.post(
  "/",
  authenticate,
  validate({ body: createItinerarySchema }),
  createItinerary
);

router.get(
  "/",
  authenticate,
  validate({ query: listItinerariesQuerySchema }),
  listItineraries
);

router.get(
  "/:id",
  authenticate,
  validate({ params: uuidParamSchema }),
  getItinerary
);

router.post(
  "/:id/confirm",
  authenticate,
  validate({ params: uuidParamSchema, body: confirmItinerarySchema }),
  confirmItinerary
);

router.post(
  "/:id/legs/:legId/fail",
  authenticate,
  validate({ params: itineraryLegParamsSchema, body: failLegSchema }),
  failLeg
);

router.post(
  "/:id/legs/:legId/swap",
  authenticate,
  validate({ params: itineraryLegParamsSchema, body: swapLegSchema }),
  swapLeg
);

router.post(
  "/:id/legs/:legId/cancel",
  authenticate,
  validate({ params: itineraryLegParamsSchema }),
  cancelLeg
);

export default router;
