import { AppError } from "../../../shared/errors/app-error.js";
import * as vendorBookingsRepository from "../repositories/vendor-bookings.repository.js";
import type { VendorBookingsQuery } from "../schemas/vendor-bookings.schemas.js";

export async function getVendorBookings(
  userId: string,
  query: VendorBookingsQuery
) {
  const vendor = await vendorBookingsRepository.findVendorProfileByUserId(userId);
  if (!vendor) {
    throw AppError.notFound("Vendor profile not found", "VENDOR_PROFILE_NOT_FOUND");
  }

  const { items, total } = await vendorBookingsRepository.findVendorBookingLegs(
    vendor.id,
    {
      status: query.status,
      category: query.category,
      page: query.page,
      limit: query.limit,
    }
  );

  return {
    items,
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.ceil(total / query.limit),
    },
  };
}

export async function completeVendorBookingLeg(userId: string, legId: string) {
  const vendor = await vendorBookingsRepository.findVendorProfileByUserId(userId);
  if (!vendor) {
    throw AppError.notFound("Vendor profile not found", "VENDOR_PROFILE_NOT_FOUND");
  }

  const leg = await vendorBookingsRepository.findBookingLegById(legId);
  if (!leg) {
    throw AppError.notFound("Booking leg not found", "BOOKING_LEG_NOT_FOUND");
  }

  if (leg.vendorId !== vendor.id) {
    throw AppError.forbidden("You do not own this booking", "FORBIDDEN");
  }

  if (leg.status !== "CONFIRMED") {
    throw AppError.badRequest(
      `Cannot complete booking leg in ${leg.status} status`,
      "INVALID_BOOKING_STATUS"
    );
  }

  const nextEscrowStatus = leg.escrowStatus === "HELD" ? "RELEASED" : leg.escrowStatus;

  return vendorBookingsRepository.completeBookingLeg(
    leg.id,
    leg.itineraryId,
    nextEscrowStatus
  );
}
