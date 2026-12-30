import { AppError } from "../../../shared/errors/app-error.js";
import * as availabilityRepository from "../repositories/availability.repository.js";
import type { AvailabilityQuery } from "../schemas/availability.schemas.js";
import { normalizeToMidnightUTC, preciseRangesOverlap, rangesOverlap } from "../utils/date-overlap.util.js";

const MS_PER_DAY = 86_400_000;

type ListingWithInventory = NonNullable<
  Awaited<ReturnType<typeof availabilityRepository.findListingWithInventory>>
>;

interface ActiveLegSummary {
  id: string;
  quantity: number;
  startDate: Date | null;
  endDate: Date | null;
  selectedRoomTypeId: string | null;
}

function requireDateRange(query: AvailabilityQuery): { startDate: Date; endDate: Date } {
  if (!query.startDate || !query.endDate) {
    throw AppError.badRequest(
      "startDate and endDate query parameters are required for this listing type",
      "DATES_REQUIRED"
    );
  }
  return { startDate: query.startDate, endDate: query.endDate };
}

function computeNights(startDate: Date, endDate: Date): number {
  const startMs = normalizeToMidnightUTC(startDate).getTime();
  const endMs = normalizeToMidnightUTC(endDate).getTime();
  return Math.max(1, Math.round((endMs - startMs) / MS_PER_DAY));
}

function legOverlapsRange(leg: ActiveLegSummary, startDate: Date, endDate: Date): boolean {
  // Undated active legs conservatively block inventory until explicitly timed.
  if (!leg.startDate || !leg.endDate) {
    return true;
  }
  return rangesOverlap(leg.startDate, leg.endDate, startDate, endDate);
}

// Cabs book by exact hour, not by night, so comparisons must not be normalized to midnight.
function legOverlapsRangeExact(leg: ActiveLegSummary, startDate: Date, endDate: Date): boolean {
  if (!leg.startDate || !leg.endDate) {
    return true;
  }
  return preciseRangesOverlap(leg.startDate, leg.endDate, startDate, endDate);
}

function buildPackageAvailability(listing: ListingWithInventory) {
  if (!listing.tourPackage) {
    throw AppError.notFound("Listing inventory not found", "LISTING_INVENTORY_NOT_FOUND");
  }

  const { maxGroupSize, bookedCount, pricePerPerson, startDate, endDate } = listing.tourPackage;
  const remainingSlots = Math.max(0, maxGroupSize - bookedCount);

  return {
    listingId: listing.id,
    type: "PACKAGE" as const,
    isAvailable: remainingSlots > 0,
    maxGroupSize,
    bookedCount,
    remainingSlots,
    pricePerPerson,
    currency: listing.currency,
    startDate,
    endDate,
  };
}

function buildBusAvailability(listing: ListingWithInventory) {
  if (!listing.bus) {
    throw AppError.notFound("Listing inventory not found", "LISTING_INVENTORY_NOT_FOUND");
  }

  const { totalSeats, availableSeats, departureTime, arrivalTime, seats } = listing.bus;

  return {
    listingId: listing.id,
    type: "BUS" as const,
    isAvailable: availableSeats > 0,
    totalSeats,
    availableSeats,
    departureTime,
    arrivalTime,
    currency: listing.currency,
    seats: seats.map((seat) => ({
      id: seat.id,
      seatNumber: seat.seatNumber,
      seatClass: seat.seatClass,
      price: seat.price,
      isBooked: seat.isBooked,
    })),
  };
}

async function buildAccommodationAvailability(
  listing: ListingWithInventory,
  query: AvailabilityQuery
) {
  if (!listing.accommodation) {
    throw AppError.notFound("Listing inventory not found", "LISTING_INVENTORY_NOT_FOUND");
  }

  const { startDate, endDate } = requireDateRange(query);
  const nights = computeNights(startDate, endDate);
  const activeLegs = await availabilityRepository.findActiveLegsForListing(listing.id);

  const bookedByRoomType = new Map<string, number>();
  for (const leg of activeLegs) {
    if (!leg.selectedRoomTypeId || !legOverlapsRange(leg, startDate, endDate)) {
      continue;
    }
    const prev = bookedByRoomType.get(leg.selectedRoomTypeId) ?? 0;
    bookedByRoomType.set(leg.selectedRoomTypeId, prev + leg.quantity);
  }

  const roomTypes = listing.accommodation.roomTypes.map((room) => {
    const bookedRooms = bookedByRoomType.get(room.id) ?? 0;
    const availableRooms = Math.max(0, room.totalRooms - bookedRooms);
    return {
      id: room.id,
      name: room.name,
      capacity: room.capacity,
      totalRooms: room.totalRooms,
      bookedRooms,
      availableRooms,
      pricePerNight: room.pricePerNight,
      totalPriceForStay: room.pricePerNight * nights,
    };
  });

  return {
    listingId: listing.id,
    type: "ACCOMMODATION" as const,
    isAvailable: roomTypes.some((room) => room.availableRooms > 0),
    startDate: normalizeToMidnightUTC(startDate),
    endDate: normalizeToMidnightUTC(endDate),
    nights,
    currency: listing.currency,
    roomTypes,
  };
}

async function buildCabAvailability(listing: ListingWithInventory, query: AvailabilityQuery) {
  if (!listing.cab) {
    throw AppError.notFound("Listing inventory not found", "LISTING_INVENTORY_NOT_FOUND");
  }

  const { startDate, endDate } = requireDateRange(query);
  const activeLegs = await availabilityRepository.findActiveLegsForListing(listing.id);
  const hasConflict = activeLegs.some((leg) => legOverlapsRangeExact(leg, startDate, endDate));

  return {
    listingId: listing.id,
    type: "CAB" as const,
    isAvailable: listing.cab.isAvailable && !hasConflict,
    startDate: normalizeToMidnightUTC(startDate),
    endDate: normalizeToMidnightUTC(endDate),
    vehicleType: listing.cab.vehicleType,
    vehicleModel: listing.cab.vehicleModel,
    seatingCapacity: listing.cab.seatingCapacity,
    baseFare: listing.cab.baseFare,
    perKmRate: listing.cab.perKmRate,
    currency: listing.currency,
  };
}

/** Return real-time inventory availability for any active, KYC-verified listing. */
export async function getListingAvailability(listingId: string, query: AvailabilityQuery) {
  const listing = await availabilityRepository.findListingWithInventory(listingId);

  if (!listing || !listing.isActive || !listing.vendor.kycVerified) {
    throw AppError.notFound("Listing not found", "LISTING_NOT_FOUND");
  }

  switch (listing.type) {
    case "PACKAGE":
      return buildPackageAvailability(listing);
    case "BUS":
      return buildBusAvailability(listing);
    case "ACCOMMODATION":
      return buildAccommodationAvailability(listing, query);
    case "CAB":
      return buildCabAvailability(listing, query);
  }
}