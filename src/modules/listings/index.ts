import { Router } from "express";
import listingRoutes from "./routes/listing.routes.js";

export const listingsRouter = Router();

listingsRouter.use(listingRoutes);
