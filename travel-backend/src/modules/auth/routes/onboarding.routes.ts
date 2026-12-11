import { Router } from "express";
import { validate } from "../../../shared/middleware/validate.middleware.js";
import * as onboardingController from "../controllers/onboarding.controller.js";
import { authenticate } from "../middleware/authenticate.middleware.js";
import {
  switchRoleSchema,
  travellerOnboardingSchema,
  updateProfileSchema,
  vendorOnboardingSchema,
} from "../schemas/onboarding.schemas.js";

const router = Router();

router.get(
  "/me",
  authenticate,
  onboardingController.getMe
);

router.patch(
  "/profile",
  authenticate,
  validate({ body: updateProfileSchema }),
  onboardingController.updateProfile
);

router.post(
  "/onboarding/traveller",
  authenticate,
  validate({ body: travellerOnboardingSchema }),
  onboardingController.onboardTraveller
);

router.post(
  "/onboarding/vendor",
  authenticate,
  validate({ body: vendorOnboardingSchema }),
  onboardingController.onboardVendor
);

router.patch(
  "/active-role",
  authenticate,
  validate({ body: switchRoleSchema }),
  onboardingController.switchActiveRole
);

export default router;
