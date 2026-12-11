import { Router } from "express";
import { rateLimit, byEmail} from "../../../shared/middleware/rate-limit.middleware.js";
import { validate } from "../../../shared/middleware/validate.middleware.js";
import * as passwordController from "../controllers/password.controller.js";
import {
  forgotPasswordSchema,
  resetPasswordSchema,
  verifyResetOtpSchema,
} from "../schemas/password.schemas.js";

const router = Router();

router.post(
  "/forgot-password",
  rateLimit({ windowMs: 15 * 60 * 1000, max: 3, keyPrefix: "auth:forgot-password" }),
  rateLimit({ windowMs: 15 * 60 * 1000, max: 3, keyPrefix: "auth:forgot-password:account", keyBy: byEmail }),
  validate({ body: forgotPasswordSchema }),
  passwordController.forgotPassword
);

router.post(
  "/verify-reset-otp",
  rateLimit({ windowMs: 10 * 60 * 1000, max: 10, keyPrefix: "auth:verify-reset-otp" }),
  rateLimit({ windowMs: 10 * 60 * 1000, max: 10, keyPrefix: "auth:verify-reset-otp:account", keyBy: byEmail }),
  validate({ body: verifyResetOtpSchema }),
  passwordController.verifyResetOtp
);

router.post(
  "/reset-password",
  rateLimit({ windowMs: 15 * 60 * 1000, max: 5, keyPrefix: "auth:reset-password" }),
  validate({ body: resetPasswordSchema }),
  passwordController.resetPassword
);

export default router;
