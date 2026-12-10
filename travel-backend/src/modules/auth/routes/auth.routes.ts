import { Router } from "express";
import { rateLimit } from "../../../shared/middleware/rate-limit.middleware.js";
import { validate } from "../../../shared/middleware/validate.middleware.js";
import * as authController from "../controllers/auth.controller.js";
import {
  loginSchema,
  registerSchema,
  resendOtpSchema,
  verifyOtpSchema,
} from "../schemas/auth.schemas.js";

const router = Router();

router.post(
  "/register",
  rateLimit({ windowMs: 10 * 60 * 1000, max: 5, keyPrefix: "auth:register" }),
  validate({ body: registerSchema }),
  authController.register
);

router.post(
  "/verify-otp",
  rateLimit({ windowMs: 10 * 60 * 1000, max: 10, keyPrefix: "auth:verify-otp" }),
  validate({ body: verifyOtpSchema }),
  authController.verifyOtp
);

router.post(
  "/resend-otp",
  rateLimit({ windowMs: 10 * 60 * 1000, max: 3, keyPrefix: "auth:resend-otp" }),
  validate({ body: resendOtpSchema }),
  authController.resendOtp
);

router.post(
  "/login",
  rateLimit({ windowMs: 15 * 60 * 1000, max: 10, keyPrefix: "auth:login" }),
  validate({ body: loginSchema }),
  authController.login
);

export default router;
