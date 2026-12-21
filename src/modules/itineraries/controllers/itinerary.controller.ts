import type { NextFunction, Request, Response } from "express";
import * as itineraryService from "../services/itinerary.service.js";
import type {
  ConfirmItineraryInput,
  CreateItineraryInput,
  FailLegInput,
  ListItinerariesQuery,
  SwapLegInput,
} from "../schemas/itinerary.schemas.js";

export async function createItinerary(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { itinerary, isReplay } = await itineraryService.createItinerary(
      req.user!.userId,
      req.body as CreateItineraryInput
    );

    res.status(isReplay ? 200 : 201).json({
      success: true,
      message: isReplay ? "Existing itinerary returned" : "Itinerary reserved",
      data: { itinerary },
    });
  } catch (error) {
    next(error);
  }
}

export async function listItineraries(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const result = await itineraryService.getTravellerItineraries(
      req.user!.userId,
      res.locals.query as ListItinerariesQuery
    );

    res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    next(error);
  }
}

export async function getItinerary(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const itinerary = await itineraryService.getItineraryById(
      req.user!.userId,
      req.params.id as string
    );

    res.status(200).json({
      success: true,
      data: { itinerary },
    });
  } catch (error) {
    next(error);
  }
}

export async function confirmItinerary(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const itinerary = await itineraryService.confirmItinerary(
      req.user!.userId,
      req.params.id as string,
      req.body as ConfirmItineraryInput
    );

    res.status(200).json({
      success: true,
      message: "Itinerary confirmed",
      data: { itinerary },
    });
  } catch (error) {
    next(error);
  }
}

export async function failLeg(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const itinerary = await itineraryService.failLeg(
      req.user!.userId,
      req.params.id as string,
      req.params.legId as string,
      req.body as FailLegInput
    );

    res.status(200).json({
      success: true,
      message: "Leg marked as failed",
      data: { itinerary },
    });
  } catch (error) {
    next(error);
  }
}

export async function swapLeg(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const itinerary = await itineraryService.swapLeg(
      req.user!.userId,
      req.params.id as string,
      req.params.legId as string,
      req.body as SwapLegInput
    );

    res.status(200).json({
      success: true,
      message: "Failed leg swapped successfully",
      data: { itinerary },
    });
  } catch (error) {
    next(error);
  }
}

export async function cancelLeg(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const itinerary = await itineraryService.cancelLeg(
      req.user!.userId,
      req.params.id as string,
      req.params.legId as string
    );

    res.status(200).json({
      success: true,
      message: "Leg cancelled",
      data: { itinerary },
    });
  } catch (error) {
    next(error);
  }
}
