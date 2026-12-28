import type { NextFunction, Request, Response } from "express";
import * as vendorBookingsService from "../services/vendor-bookings.service.js";
import type { VendorBookingsQuery } from "../schemas/vendor-bookings.schemas.js";

export async function listVendorBookings(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const result = await vendorBookingsService.getVendorBookings(
      req.user!.userId,
      res.locals.query as VendorBookingsQuery
    );

    res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    next(error);
  }
}

export async function completeVendorBooking(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const booking = await vendorBookingsService.completeVendorBookingLeg(
      req.user!.userId,
      req.params.legId as string
    );

    res.status(200).json({
      success: true,
      message: "Booking completed",
      data: { booking },
    });
  } catch (error) {
    next(error);
  }
}
