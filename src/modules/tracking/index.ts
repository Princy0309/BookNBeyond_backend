import { Router } from "express";
import trackingRoutes from "./routes/tracking.routes.js";

export const trackingRouter = Router();

trackingRouter.use(trackingRoutes);
