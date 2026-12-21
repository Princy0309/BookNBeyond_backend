import { Router } from "express";
import itineraryRoutes from "./routes/itinerary.routes.js";

export const itinerariesRouter = Router();

itinerariesRouter.use(itineraryRoutes);
