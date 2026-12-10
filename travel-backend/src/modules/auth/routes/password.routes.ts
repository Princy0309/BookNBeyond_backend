import { Router } from "express";
import { rateLimit } from "../../../shared/middleware/rate-limit.middleware";
import { validate } from "../../../shared/middleware/validate.middleware";
import * as passwordController from "../controllers/password.controller";
import {
  forgotPasswordSchema,
  resetPasswordSchema,
  verifyResetOtpSchema,
} from "../schemas/password.schemas";

const router = Router();

router.post(
  "/forgot-password",
  rateLimit({ windowMs: 15 * 60 * 1000, max: 3, keyPrefix: "auth:forgot-password" }),
  validate({ body: forgotPasswordSchema }),
  passwordController.forgotPassword
);

router.post(
  "/verify-reset-otp",
  rateLimit({ windowMs: 10 * 60 * 1000, max: 10, keyPrefix: "auth:verify-reset-otp" }),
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
