import { NextFunction, Request, Response } from "express";
import * as authService from "../services/auth.service.js";

function extractMeta(req: Request) {
  return {
    deviceInfo: req.headers["user-agent"] || "unknown",
    ipAddress: req.ip || req.socket.remoteAddress || "unknown",
  };
}

export async function register(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const result = await authService.register(req.body);
    res.status(201).json({
      success: true,
      message: "Registration initiated. Please verify the OTP sent to your email",
      data: result,
    });
  } catch (error) {
    next(error);
  }
}

export async function verifyOtp(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const result = await authService.verifyRegistrationOtp(req.body, extractMeta(req));
    res.status(200).json({
      success: true,
      message: "Email verified successfully",
      data: result,
    });
  } catch (error) {
    next(error);
  }
}

export async function resendOtp(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    await authService.resendRegistrationOtp(req.body.email);
    res.status(200).json({
      success: true,
      message: "If the account exists and is unverified, a new OTP has been sent",
    });
  } catch (error) {
    next(error);
  }
}

export async function login(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const result = await authService.login(req.body, extractMeta(req));
    res.status(200).json({
      success: true,
      message: "Logged in successfully",
      data: result,
    });
  } catch (error) {
    next(error);
  }
}
