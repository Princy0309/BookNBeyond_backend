import { Router } from "express";
import searchRoutes from "./routes/search.routes.js";

export const searchRouter = Router();

searchRouter.use(searchRoutes);
