import type { NextFunction, Request, Response } from "express";
import { AppError } from "../../../shared/errors/app-error.js";
import type { Role } from "../auth.types.js";

export function authorize(...allowedRoles: Role[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(AppError.unauthorized());
      return;
    }

    const { roles, lastActiveRole } = req.user;
    const isAdmin = roles.includes("ADMIN");
    const hasAllowedActiveRole = allowedRoles.includes(lastActiveRole);

    if (!isAdmin && !hasAllowedActiveRole) {
      next(AppError.forbidden("You do not have permission to perform this action"));
      return;
    }

    next();
  };
}