import type { NextFunction, Request, Response } from "express";
import * as trackingService from "../services/tracking.service.js";
import type {
  AdvanceMilestoneInput,
  CreateTrackingInput,
  UpdateLocationInput,
} from "../schemas/tracking.schemas.js";

export async function createTracking(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const tracking = await trackingService.createTrackingSession(
      req.user!.userId,
      req.body as CreateTrackingInput
    );

    res.status(201).json({
      success: true,
      message: "Tracking session created",
      data: { tracking },
    });
  } catch (error) {
    next(error);
  }
}

export async function getTracking(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const tracking = await trackingService.getTrackingSession(
      req.params.id as string
    );

    res.status(200).json({
      success: true,
      data: { tracking },
    });
  } catch (error) {
    next(error);
  }
}

export async function updateLocation(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const tracking = await trackingService.updateLiveLocation(
      req.user!.userId,
      req.params.id as string,
      req.body as UpdateLocationInput
    );

    res.status(200).json({
      success: true,
      message: "Location updated",
      data: { tracking },
    });
  } catch (error) {
    next(error);
  }
}

export async function advanceMilestone(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const tracking = await trackingService.advanceMilestone(
      req.user!.userId,
      req.params.id as string,
      req.body as AdvanceMilestoneInput
    );

    res.status(200).json({
      success: true,
      message: "Milestone advanced",
      data: { tracking },
    });
  } catch (error) {
    next(error);
  }
}
