import { Router } from "express";
import availabilityRoutes from "./routes/availability.routes.js";

export const availabilityRouter = Router();

availabilityRouter.use(availabilityRoutes);