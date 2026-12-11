import { Router } from "express";
import { rateLimit } from "../../../shared/middleware/rate-limit.middleware.js";
import { validate } from "../../../shared/middleware/validate.middleware.js";
import * as sessionController from "../controllers/session.controller.js";
import { authenticate } from "../middleware/authenticate.middleware.js";
import {
  logoutSchema,
  refreshTokenSchema,
  sessionIdParamSchema,
} from "../schemas/session.schemas.js";

const router = Router();

router.post(
  "/refresh",
  rateLimit({ windowMs: 15 * 60 * 1000, max: 30, keyPrefix: "auth:refresh" }),
  validate({ body: refreshTokenSchema }),
  sessionController.refresh
);

router.post(
  "/logout",
  validate({ body: logoutSchema }),
  sessionController.logout
);

router.post("/logout-all", authenticate, sessionController.logoutAll);

router.get("/sessions", authenticate, sessionController.listSessions);

router.delete(
  "/sessions/:sessionId",
  authenticate,
  validate({ params: sessionIdParamSchema }),
  sessionController.revokeSession
);

export default router;