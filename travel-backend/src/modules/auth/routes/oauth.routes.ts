import { Router } from "express";
import { rateLimit } from "../../../shared/middleware/rate-limit.middleware";
import { validate } from "../../../shared/middleware/validate.middleware";
import * as oauthController from "../controllers/oauth.controller";
import { googleAuthSchema } from "../schemas/oauth.schemas";

const router = Router();

router.post(
  "/google",
  rateLimit({ windowMs: 15 * 60 * 1000, max: 20, keyPrefix: "auth:google" }),
  validate({ body: googleAuthSchema }),
  oauthController.googleAuth
);

export default router;
