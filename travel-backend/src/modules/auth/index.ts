import { Router } from "express";
import authRoutes from "./routes/auth.routes.js";
import oauthRoutes from "./routes/oauth.routes.js";
import passwordRoutes from "./routes/password.routes.js";
import sessionRoutes from "./routes/session.routes.js";

export const authRouter = Router();

authRouter.use(authRoutes);
authRouter.use(oauthRoutes);
authRouter.use(passwordRoutes);
authRouter.use(sessionRoutes);

export { authenticate } from "./middleware/authenticate.middleware.js";
export { authorize } from "./middleware/authorize.middleware.js";