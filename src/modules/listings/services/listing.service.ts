import type { ListingType, VendorServiceType } from "@prisma/client";
import { AppError } from "../../../shared/errors/app-error.js";
import * as listingRepository from "../repositories/listing.repository.js";
import type {
  CreateListingInput,
  UpdateListingInput,
  UpdateRoomTypeInput,
  VendorListingsQuery,
} from "../schemas/listing.schemas.js";

const LISTING_TO_VENDOR_SERVICE: Record<ListingType, VendorServiceType> = {
  ACCOMMODATION: "ACCOMMODATION",
  BUS: "BUS",
  CAB: "CAB",
  PACKAGE: "AGENCY",
};

function computeBasePrice(input: CreateListingInput): number {
  if (input.type === "ACCOMMODATION") {
    return Math.min(...input.roomTypes.map((r) => r.pricePerNight));
  }
  if (input.type === "BUS") {
    return Math.min(...input.seats.map((s) => s.price));
  }
  if (input.type === "CAB") {
    return input.baseFare;
  }
  return input.pricePerPerson;
}

export async function createVendorListing(userId: string, input: CreateListingInput) {
  const vendor = await listingRepository.findVendorProfileByUserId(userId);
  if (!vendor) {
    throw AppError.notFound("Vendor profile not found", "VENDOR_PROFILE_NOT_FOUND");
  }

  if (!vendor.kycVerified) {
    throw AppError.forbidden(
      "Vendor must complete KYC verification before creating listings",
      "VENDOR_NOT_VERIFIED"
    );
  }

  const requiredService = LISTING_TO_VENDOR_SERVICE[input.type];
  if (!vendor.services.includes(requiredService)) {
    throw AppError.forbidden(
      `Vendor is not onboarded for ${requiredService} service`,
      "SERVICE_TYPE_NOT_ENABLED"
    );
  }

  if (input.type === "BUS" && input.arrivalTime <= input.departureTime) {
    throw AppError.badRequest(
      "Bus arrivalTime must be after departureTime",
      "INVALID_BUS_SCHEDULE"
    );
  }

  if (input.type === "PACKAGE" && input.endDate < input.startDate) {
    throw AppError.badRequest(
      "Package endDate must be on or after startDate",
      "INVALID_PACKAGE_DATES"
    );
  }

  const basePrice = computeBasePrice(input);
  return listingRepository.createListing(vendor.id, basePrice, input);
}

export async function getPublicListingById(id: string) {
  const listing = await listingRepository.findListingById(id);
  if (!listing || !listing.isActive || !listing.vendor.kycVerified) {
    throw AppError.notFound("Listing not found", "LISTING_NOT_FOUND");
  }
  return listing;
}

export async function getVendorListings(userId: string, query: VendorListingsQuery) {
  const vendor = await listingRepository.findVendorProfileByUserId(userId);
  if (!vendor) {
    throw AppError.notFound("Vendor profile not found", "VENDOR_PROFILE_NOT_FOUND");
  }

  const { items, total } = await listingRepository.findVendorListings(vendor.id, {
    type: query.type,
    isActive: query.isActive,
    page: query.page,
    limit: query.limit,
  });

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

export async function updateVendorListing(
  userId: string,
  listingId: string,
  input: UpdateListingInput
) {
  const listing = await listingRepository.findListingById(listingId);
  if (!listing) {
    throw AppError.notFound("Listing not found", "LISTING_NOT_FOUND");
  }

  if (listing.vendor.userId !== userId) {
    throw AppError.forbidden("You do not own this listing", "FORBIDDEN");
  }

  return listingRepository.updateListingById(listingId, listing.type, input);
}

export async function deleteVendorListing(userId: string, listingId: string) {
  const listing = await listingRepository.findListingById(listingId);
  if (!listing) {
    throw AppError.notFound("Listing not found", "LISTING_NOT_FOUND");
  }

  if (listing.vendor.userId !== userId) {
    throw AppError.forbidden("You do not own this listing", "FORBIDDEN");
  }

  await listingRepository.deleteListingById(listingId);
}

export async function updateVendorRoomType(
  userId: string,
  listingId: string,
  roomId: string,
  input: UpdateRoomTypeInput
) {
  const listing = await listingRepository.findListingById(listingId);
  if (!listing) {
    throw AppError.notFound("Listing not found", "LISTING_NOT_FOUND");
  }

  if (listing.vendor.userId !== userId) {
    throw AppError.forbidden("You do not own this listing", "FORBIDDEN");
  }

  if (listing.type !== "ACCOMMODATION" || !listing.accommodation) {
    throw AppError.badRequest(
      "Room management is only supported for ACCOMMODATION listings",
      "INVALID_LISTING_TYPE"
    );
  }

  const roomExists = listing.accommodation.roomTypes.some((r) => r.id === roomId);
  if (!roomExists) {
    throw AppError.notFound("Room type not found", "ROOM_TYPE_NOT_FOUND");
  }

  return listingRepository.updateRoomTypeById(
    listingId,
    listing.accommodation.id,
    roomId,
    input
  );
}
