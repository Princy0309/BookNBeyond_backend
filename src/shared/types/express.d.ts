import type { TokenPayload } from "../../modules/auth/auth.types.js";

declare module "express-serve-static-core" {
  interface Request {
    requestId: string;
    user?: TokenPayload;
  }
}