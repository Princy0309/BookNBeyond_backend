import { Router } from "express";
import { rateLimit } from "../../../shared/middleware/rate-limit.middleware.js";
import { validate } from "../../../shared/middleware/validate.middleware.js";
import { search } from "../controllers/search.controller.js";
import { searchQuerySchema } from "../schemas/search.schemas.js";

const router = Router();

router.get(
  "/",
  rateLimit({ windowMs: 60_000, max: 120, keyPrefix: "search" }),
  validate({ query: searchQuerySchema }),
  search
);

export default router;
