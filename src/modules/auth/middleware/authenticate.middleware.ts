import type { NextFunction, Request, Response } from "express";
import { AppError } from "../../../shared/errors/app-error.js";
import { verifyAccessToken } from "../services/token.service.js";

function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header) {
    return null;
  }

  const match = /^Bearer\s+(.+)$/i.exec(header);
  if (!match) {
    return null;
  }

  const [, token] = match;
  return token ? token.trim() : null;
}

export async function authenticate(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const token = extractBearerToken(req);
    if (!token) {
      throw AppError.unauthorized("Missing or invalid Authorization header", "MISSING_ACCESS_TOKEN");
    }

    req.user = await verifyAccessToken(token);
    next();
  } catch (error) {
    next(error);
  }
}