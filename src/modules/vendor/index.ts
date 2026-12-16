import { Router } from "express";
import vendorApplicationRoutes from "./routes/vendor-application.routes.js";

export const vendorRouter = Router();

vendorRouter.use(vendorApplicationRoutes);