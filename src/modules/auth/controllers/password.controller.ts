import { NextFunction, Request, Response } from "express";
import * as passwordResetService from "../services/password-reset.service.js";

export async function forgotPassword(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    await passwordResetService.requestPasswordReset(req.body.email);
    res.status(200).json({
      success: true,
      message: "If an account with that email exists, a password reset OTP has been sent",
    });
  } catch (error) {
    next(error);
  }
}

export async function verifyResetOtp(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const result = await passwordResetService.verifyResetOtp(req.body.email, req.body.otp);
    res.status(200).json({
      success: true,
      message: "OTP verified",
      data: result,
    });
  } catch (error) {
    next(error);
  }
}

export async function resetPassword(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const result = await passwordResetService.resetPassword(
      req.body.resetToken,
      req.body.newPassword,
      {
        deviceInfo: req.headers["user-agent"] || "unknown",
        ipAddress: req.ip || req.socket.remoteAddress || "unknown",
      }
    );

    res.status(200).json({
      success: true,
      message: "Password reset successful",
      data: result,
    });
  } catch (error) {
    next(error);
  }
}
