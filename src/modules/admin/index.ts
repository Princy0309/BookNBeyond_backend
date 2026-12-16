import { Router } from "express";
import vendorReviewRoutes from "./routes/vendor-review.routes.js";

export const adminRouter = Router();

adminRouter.use(vendorReviewRoutes);