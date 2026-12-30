import type { NextFunction, Request, Response } from "express";
import * as listingService from "../services/listing.service.js";
import type {
  CreateListingInput,
  UpdateListingInput,
  UpdateRoomTypeInput,
  VendorListingsQuery,
} from "../schemas/listing.schemas.js";

export async function createListing(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const listing = await listingService.createVendorListing(
      req.user!.userId,
      req.body as CreateListingInput
    );

    res.status(201).json({
      success: true,
      message: "Listing created",
      data: { listing },
    });
  } catch (error) {
    next(error);
  }
}

export async function getListing(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const listing = await listingService.getPublicListingById(req.params.id as string);
    res.status(200).json({
      success: true,
      data: { listing },
    });
  } catch (error) {
    next(error);
  }
}

export async function getMyListings(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const result = await listingService.getVendorListings(
      req.user!.userId,
      res.locals.query as VendorListingsQuery
    );

    res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    next(error);
  }
}

export async function updateListing(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const listing = await listingService.updateVendorListing(
      req.user!.userId,
      req.params.id as string,
      req.body as UpdateListingInput
    );

    res.status(200).json({
      success: true,
      message: "Listing updated",
      data: { listing },
    });
  } catch (error) {
    next(error);
  }
}

export async function deleteListing(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    await listingService.deleteVendorListing(
      req.user!.userId,
      req.params.id as string
    );

    res.status(200).json({
      success: true,
      message: "Listing deleted",
    });
  } catch (error) {
    next(error);
  }
}

export async function updateRoomType(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const listing = await listingService.updateVendorRoomType(
      req.user!.userId,
      req.params.id as string,
      req.params.roomId as string,
      req.body as UpdateRoomTypeInput
    );

    res.status(200).json({
      success: true,
      message: "Room type updated",
      data: { listing },
    });
  } catch (error) {
    next(error);
  }
}
