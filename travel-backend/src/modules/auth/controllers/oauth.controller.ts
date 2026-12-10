import { NextFunction, Request, Response } from "express";
import { authenticateWithGoogle } from "../services/google-auth.service.js";

export async function googleAuth(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const result = await authenticateWithGoogle(req.body.idToken, {
      deviceInfo: req.headers["user-agent"] || "unknown",
      ipAddress: req.ip || req.socket.remoteAddress || "unknown",
    });

    res.status(200).json({
      success: true,
      message: "Google authentication successful",
      data: result,
    });
  } catch (error) {
    next(error);
  }
}
