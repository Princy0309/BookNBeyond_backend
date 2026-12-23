import { Router } from "express";
import vendorApplicationRoutes from "./routes/vendor-application.routes.js";
import vendorPayoutRoutes from "./routes/vendor-payout.routes.js";

export const vendorRouter = Router();

vendorRouter.use(vendorApplicationRoutes);
vendorRouter.use(vendorPayoutRoutes);