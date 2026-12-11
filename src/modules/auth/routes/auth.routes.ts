import { Router } from "express";
import { rateLimit, byEmail, byIdentifier } from "../../../shared/middleware/rate-limit.middleware.js";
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
  rateLimit({ windowMs: 10 * 60 * 1000, max: 5, keyPrefix: "auth:register:account", keyBy: byEmail }),
  validate({ body: registerSchema }),
  authController.register
);

router.post(
  "/verify-otp",
  rateLimit({ windowMs: 10 * 60 * 1000, max: 10, keyPrefix: "auth:verify-otp" }),
  rateLimit({ windowMs: 10 * 60 * 1000, max: 10, keyPrefix: "auth:verify-otp:account", keyBy: byEmail }),
  validate({ body: verifyOtpSchema }),
  authController.verifyOtp
);

router.post(
  "/resend-otp",
  rateLimit({ windowMs: 10 * 60 * 1000, max: 3, keyPrefix: "auth:resend-otp" }),
  rateLimit({ windowMs: 10 * 60 * 1000, max: 3, keyPrefix: "auth:resend-otp:account", keyBy: byEmail }),
  validate({ body: resendOtpSchema }),
  authController.resendOtp
);

router.post(
  "/login",
  rateLimit({ windowMs: 15 * 60 * 1000, max: 10, keyPrefix: "auth:login" }),
  rateLimit({ windowMs: 15 * 60 * 1000, max: 10, keyPrefix: "auth:login:account", keyBy: byIdentifier }),
  validate({ body: loginSchema }),
  authController.login
);

export default router;
