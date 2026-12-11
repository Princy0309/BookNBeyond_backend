import { NextFunction, Request, Response } from "express";
import { AppError } from "../../../shared/errors/app-error.js";
import * as onboardingService from "../services/onboarding.service.js";

function extractMeta(req: Request) {
  return {
    deviceInfo: req.headers["user-agent"] || "unknown",
    ipAddress: req.ip || req.socket.remoteAddress || "unknown",
  };
}

export async function getMe(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw AppError.unauthorized();
    }
    const user = await onboardingService.getCurrentUser(req.user.userId);
    res.status(200).json({
      success: true,
      data: { user },
    });
  } catch (error) {
    next(error);
  }
}

export async function updateProfile(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw AppError.unauthorized();
    }
    const user = await onboardingService.updateProfile(req.user.userId, req.body);
    res.status(200).json({
      success: true,
      message: "Profile updated",
      data: { user },
    });
  } catch (error) {
    next(error);
  }
}

export async function onboardTraveller(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw AppError.unauthorized();
    }
    const result = await onboardingService.completeTravellerOnboarding(
      req.user.userId,
      req.body,
      extractMeta(req)
    );
    res.status(200).json({
      success: true,
      message: "Traveller onboarding completed",
      data: result,
    });
  } catch (error) {
    next(error);
  }
}

export async function onboardVendor(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw AppError.unauthorized();
    }
    const result = await onboardingService.completeVendorOnboarding(
      req.user.userId,
      req.body,
      extractMeta(req)
    );
    res.status(200).json({
      success: true,
      message: "Vendor onboarding completed",
      data: result,
    });
  } catch (error) {
    next(error);
  }
}

export async function switchActiveRole(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw AppError.unauthorized();
    }
    const result = await onboardingService.switchActiveRole(
      req.user.userId,
      req.body.role,
      extractMeta(req)
    );
    res.status(200).json({
      success: true,
      message: "Active role updated",
      data: result,
    });
  } catch (error) {
    next(error);
  }
}
