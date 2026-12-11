import type { NextFunction, Request, Response } from "express";
import { AppError } from "../../../shared/errors/app-error.js";
import * as sessionService from "../services/session.service.js";

function extractMeta(req: Request) {
  return {
    deviceInfo: (req.headers["user-agent"] as string | undefined) ?? "unknown",
    ipAddress: req.ip || req.socket.remoteAddress || "unknown",
  };
}

export async function refresh(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const tokens = await sessionService.refreshSession(req.body.refreshToken, extractMeta(req));
    res.status(200).json({
      success: true,
      message: "Token refreshed successfully",
      data: { tokens },
    });
  } catch (error) {
    next(error);
  }
}

export async function logout(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    await sessionService.logout(req.body.refreshToken);
    res.status(200).json({
      success: true,
      message: "Logged out successfully",
    });
  } catch (error) {
    next(error);
  }
}

export async function logoutAll(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    if (!req.user) {
      throw AppError.unauthorized();
    }
    await sessionService.revokeAllUserSessions(req.user.userId);
    res.status(200).json({
      success: true,
      message: "Logged out from all devices",
    });
  } catch (error) {
    next(error);
  }
}

export async function listSessions(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    if (!req.user) {
      throw AppError.unauthorized();
    }
    const sessions = await sessionService.listSessions(req.user.userId);
    res.status(200).json({
      success: true,
      data: { sessions },
    });
  } catch (error) {
    next(error);
  }
}

export async function revokeSession(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    if (!req.user) {
      throw AppError.unauthorized();
    }

    const { sessionId } = req.params;
    if (typeof sessionId !== "string") {
      throw AppError.badRequest("Invalid session id");
    }

    await sessionService.revokeSession(req.user.userId, sessionId);
    res.status(200).json({
      success: true,
      message: "Session revoked",
    });
  } catch (error) {
    next(error);
  }
}