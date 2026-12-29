import type { ItineraryStatus, LegCategory, Prisma } from "@prisma/client";
import { prisma } from "../../../shared/database/prisma.js";
import { AppError } from "../../../shared/errors/app-error.js";
import { rangesOverlap } from "../../availability/utils/date-overlap.util.js";
import type { LegInput } from "../schemas/itinerary.schemas.js";

function datesOverlap(
  existingStart: Date | null,
  existingEnd: Date | null,
  requestedStart?: Date,
  requestedEnd?: Date
): boolean {
  if (!existingStart || !existingEnd || !requestedStart || !requestedEnd) {
    return true;
  }
  return rangesOverlap(existingStart, existingEnd, requestedStart, requestedEnd);
}

const itineraryInclude = {
  legs: {
    orderBy: { order: "asc" as const },
    include: {
      listing: {
        select: {
          id: true,
          title: true,
          type: true,
          city: true,
          state: true,
          images: true,
        },
      },
    },
  },
} satisfies Prisma.ItineraryInclude;

async function reserveLegInventory(
  tx: Prisma.TransactionClient,
  leg: LegInput
): Promise<{
  listingId: string;
  vendorId: string;
  category: LegCategory;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
  startDate?: Date;
  endDate?: Date;
  selectedRoomTypeId?: string;
  selectedSeatIds: string[];
}> {
  const listing = await tx.listing.findUnique({
    where: { id: leg.listingId },
    include: {
      vendor: { select: { id: true, kycVerified: true } },
      accommodation: { include: { roomTypes: true } },
      bus: { include: { seats: true } },
      cab: true,
      tourPackage: true,
    },
  });

  if (!listing || !listing.isActive || !listing.vendor.kycVerified) {
    throw AppError.notFound("Listing not found or unavailable", "LISTING_UNAVAILABLE");
  }

  if (listing.type === "PACKAGE") {
    if (!listing.tourPackage) {
      throw AppError.badRequest("Tour package details missing", "INVALID_LISTING");
    }
    const updatedRows = await tx.$executeRaw`
      UPDATE "TourPackage"
      SET "bookedCount" = "bookedCount" + ${leg.quantity}
      WHERE "listingId" = ${listing.id}
        AND "bookedCount" + ${leg.quantity} <= "maxGroupSize"
    `;
    if (updatedRows === 0) {
      throw AppError.conflict(
        "Not enough slots available in tour package",
        "INSUFFICIENT_PACKAGE_CAPACITY"
      );
    }
    const unitPrice = listing.tourPackage.pricePerPerson;
    return {
      listingId: listing.id,
      vendorId: listing.vendorId,
      category: "PACKAGE",
      quantity: leg.quantity,
      unitPrice,
      totalPrice: unitPrice * leg.quantity,
      startDate: leg.startDate ?? listing.tourPackage.startDate,
      endDate: leg.endDate ?? listing.tourPackage.endDate,
      selectedSeatIds: [],
    };
  }

  if (listing.type === "BUS") {
    if (!listing.bus) {
      throw AppError.badRequest("Bus schedule details missing", "INVALID_LISTING");
    }
    if (!leg.selectedSeatIds || leg.selectedSeatIds.length !== leg.quantity) {
      throw AppError.badRequest(
        "selectedSeatIds count must match quantity for BUS leg",
        "SEATS_REQUIRED"
      );
    }
    const uniqueSeatIds = [...new Set(leg.selectedSeatIds)];
    if (uniqueSeatIds.length !== leg.selectedSeatIds.length) {
      throw AppError.badRequest("Duplicate seat IDs are not allowed", "DUPLICATE_SEATS");
    }

    const matchedSeats = listing.bus.seats.filter((s) =>
      uniqueSeatIds.includes(s.id)
    );
    if (matchedSeats.length !== uniqueSeatIds.length) {
      throw AppError.badRequest("Invalid seat IDs for this bus", "INVALID_SEATS");
    }

    const reserveRes = await tx.busSeat.updateMany({
      where: {
        id: { in: uniqueSeatIds },
        busScheduleId: listing.bus.id,
        isBooked: false,
      },
      data: { isBooked: true },
    });

    if (reserveRes.count !== uniqueSeatIds.length) {
      throw AppError.conflict(
        "One or more selected bus seats are already booked",
        "SEATS_UNAVAILABLE"
      );
    }

    await tx.busSchedule.update({
      where: { id: listing.bus.id },
      data: { availableSeats: { decrement: uniqueSeatIds.length } },
    });

    const totalPrice = matchedSeats.reduce((sum, seat) => sum + seat.price, 0);
    return {
      listingId: listing.id,
      vendorId: listing.vendorId,
      category: "BUS",
      quantity: uniqueSeatIds.length,
      unitPrice: Math.round(totalPrice / uniqueSeatIds.length),
      totalPrice,
      startDate: leg.startDate ?? listing.bus.departureTime,
      endDate: leg.endDate ?? listing.bus.arrivalTime,
      selectedSeatIds: uniqueSeatIds,
    };
  }

  if (listing.type === "ACCOMMODATION") {
    if (!listing.accommodation) {
      throw AppError.badRequest("Accommodation details missing", "INVALID_LISTING");
    }
    if (!leg.selectedRoomTypeId) {
      throw AppError.badRequest(
        "selectedRoomTypeId is required for ACCOMMODATION leg",
        "ROOM_TYPE_REQUIRED"
      );
    }
    const roomType = listing.accommodation.roomTypes.find(
      (r) => r.id === leg.selectedRoomTypeId
    );
    if (!roomType) {
      throw AppError.badRequest("Invalid room type for this property", "INVALID_ROOM_TYPE");
    }

    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${listing.id}))`;

    const activeLegs = await tx.itineraryLeg.findMany({
      where: {
        listingId: listing.id,
        selectedRoomTypeId: roomType.id,
        status: { in: ["RESERVED", "CONFIRMED"] },
      },
      select: {
        quantity: true,
        startDate: true,
        endDate: true,
      },
    });

    const bookedRooms = activeLegs.reduce((sum, activeLeg) => {
      if (!datesOverlap(activeLeg.startDate, activeLeg.endDate, leg.startDate, leg.endDate)) {
        return sum;
      }
      return sum + activeLeg.quantity;
    }, 0);

    if (bookedRooms + leg.quantity > roomType.totalRooms) {
      throw AppError.conflict("Not enough rooms available for the selected dates", "ROOMS_UNAVAILABLE");
    }
    const nights =
      leg.startDate && leg.endDate
        ? Math.max(1, Math.ceil((leg.endDate.getTime() - leg.startDate.getTime()) / 86_400_000))
        : 1;
    const unitPrice = roomType.pricePerNight * nights;
    return {
      listingId: listing.id,
      vendorId: listing.vendorId,
      category: "ACCOMMODATION",
      quantity: leg.quantity,
      unitPrice,
      totalPrice: unitPrice * leg.quantity,
      startDate: leg.startDate,
      endDate: leg.endDate,
      selectedRoomTypeId: roomType.id,
      selectedSeatIds: [],
    };
  }

  if (!listing.cab || !listing.cab.isAvailable) {
    throw AppError.conflict("Cab is currently unavailable", "CAB_UNAVAILABLE");
  }
  if (listing.cab.seatingCapacity < leg.quantity) {
    throw AppError.badRequest(
      "Cab seating capacity is smaller than requested guests",
      "INSUFFICIENT_CAB_CAPACITY"
    );
  }

  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${listing.id}))`;

  const activeCabLegs = await tx.itineraryLeg.findMany({
    where: {
      listingId: listing.id,
      status: { in: ["RESERVED", "CONFIRMED"] },
    },
    select: {
      startDate: true,
      endDate: true,
    },
  });

  const hasOverlappingCabBooking = activeCabLegs.some((activeLeg) =>
    datesOverlap(activeLeg.startDate, activeLeg.endDate, leg.startDate, leg.endDate)
  );

  if (hasOverlappingCabBooking) {
    throw AppError.conflict(
      "Cab is already booked for the selected dates",
      "CAB_UNAVAILABLE"
    );
  }
  return {
    listingId: listing.id,
    vendorId: listing.vendorId,
    category: "CAB",
    quantity: leg.quantity,
    unitPrice: listing.cab.baseFare,
    totalPrice: listing.cab.baseFare,
    startDate: leg.startDate,
    endDate: leg.endDate,
    selectedSeatIds: [],
  };
}

async function releaseLegInventory(
  tx: Prisma.TransactionClient,
  leg: {
    listingId: string;
    category: LegCategory;
    quantity: number;
    selectedSeatIds: string[];
  }
): Promise<void> {
  if (leg.category === "PACKAGE") {
    await tx.$executeRaw`
      UPDATE "TourPackage"
      SET "bookedCount" = GREATEST(0, "bookedCount" - ${leg.quantity})
      WHERE "listingId" = ${leg.listingId}
    `;
    return;
  }

  if (leg.category === "BUS" && leg.selectedSeatIds.length > 0) {
    const released = await tx.busSeat.updateMany({
      where: {
        id: { in: leg.selectedSeatIds },
        isBooked: true,
      },
      data: { isBooked: false },
    });
    if (released.count > 0) {
      await tx.busSchedule.updateMany({
        where: { listingId: leg.listingId },
        data: { availableSeats: { increment: released.count } },
      });
    }
  }
}

export async function findByIdempotencyKey(
  travellerId: string,
  idempotencyKey: string
) {
  return prisma.itinerary.findUnique({
    where: {
      travellerId_idempotencyKey: {
        travellerId,
        idempotencyKey,
      },
    },
    include: itineraryInclude,
  });
}

export async function createItineraryWithLegs(params: {
  travellerId: string;
  title: string;
  idempotencyKey?: string;
  legs: LegInput[];
}) {
  return prisma.$transaction(async (tx) => {
    const reservedLegs = [];
    for (let i = 0; i < params.legs.length; i++) {
      const reserved = await reserveLegInventory(tx, params.legs[i]!);
      reservedLegs.push({
        order: i + 1,
        ...reserved,
      });
    }

    const totalAmount = reservedLegs.reduce((sum, l) => sum + l.totalPrice, 0);

    return tx.itinerary.create({
      data: {
        travellerId: params.travellerId,
        title: params.title,
        idempotencyKey: params.idempotencyKey,
        totalAmount,
        legs: {
          create: reservedLegs,
        },
      },
      include: itineraryInclude,
    });
  });
}

export async function findItineraryById(id: string) {
  return prisma.itinerary.findUnique({
    where: { id },
    include: itineraryInclude,
  });
}

export async function findTravellerItineraries(
  travellerId: string,
  filters: {
    status?: ItineraryStatus;
    page: number;
    limit: number;
  }
) {
  const where: Prisma.ItineraryWhereInput = {
    travellerId,
    ...(filters.status ? { status: filters.status } : {}),
  };
  const skip = (filters.page - 1) * filters.limit;

  const [items, total] = await prisma.$transaction([
    prisma.itinerary.findMany({
      where,
      include: itineraryInclude,
      orderBy: { createdAt: "desc" },
      skip,
      take: filters.limit,
    }),
    prisma.itinerary.count({ where }),
  ]);

  return { items, total };
}

export async function confirmItineraryById(id: string, paymentRef?: string) {
  return prisma.$transaction(async (tx) => {
    await tx.itineraryLeg.updateMany({
      where: {
        itineraryId: id,
        status: "RESERVED",
      },
      data: {
        status: "CONFIRMED",
        escrowStatus: "HELD",
      },
    });

    return tx.itinerary.update({
      where: { id },
      data: {
        status: "CONFIRMED",
        ...(paymentRef ? { paymentRef } : {}),
      },
      include: itineraryInclude,
    });
  });
}

export async function markLegFailed(params: {
  itineraryId: string;
  leg: {
    id: string;
    listingId: string;
    category: LegCategory;
    quantity: number;
    selectedSeatIds: string[];
  };
  failureReason: string;
}) {
  return prisma.$transaction(async (tx) => {
    await releaseLegInventory(tx, params.leg);

    await tx.itineraryLeg.update({
      where: { id: params.leg.id },
      data: {
        status: "FAILED",
        failureReason: params.failureReason,
      },
    });

    return tx.itinerary.update({
      where: { id: params.itineraryId },
      data: { status: "PARTIALLY_FAILED" },
      include: itineraryInclude,
    });
  });
}

export async function swapFailedLeg(params: {
  itineraryId: string;
  failedLegId: string;
  failedLegOrder: number;
  wasConfirmed: boolean;
  replacementInput: LegInput;
  remainingFailedCount: number;
  currentTotalAmount: number;
  failedLegTotalPrice: number;
}) {
  return prisma.$transaction(async (tx) => {
    const reserved = await reserveLegInventory(tx, params.replacementInput);

    await tx.itineraryLeg.update({
      where: { id: params.failedLegId },
      data: { status: "SWAPPED" },
    });

    await tx.itineraryLeg.create({
      data: {
        itineraryId: params.itineraryId,
        order: params.failedLegOrder,
        ...reserved,
        status: params.wasConfirmed ? "CONFIRMED" : "RESERVED",
        escrowStatus: params.wasConfirmed ? "HELD" : "PENDING",
        replacesLegId: params.failedLegId,
      },
    });

    const newTotalAmount =
      params.currentTotalAmount - params.failedLegTotalPrice + reserved.totalPrice;

    const nextItineraryStatus: ItineraryStatus =
      params.remainingFailedCount > 0
        ? "PARTIALLY_FAILED"
        : params.wasConfirmed
          ? "CONFIRMED"
          : "RESERVED";

    return tx.itinerary.update({
      where: { id: params.itineraryId },
      data: {
        totalAmount: Math.max(0, newTotalAmount),
        status: nextItineraryStatus,
      },
      include: itineraryInclude,
    });
  });
}

export async function cancelSingleLeg(params: {
  itineraryId: string;
  leg: {
    id: string;
    listingId: string;
    category: LegCategory;
    quantity: number;
    selectedSeatIds: string[];
    totalPrice: number;
    status: string;
    escrowStatus: string;
  };
  nextItineraryStatus: ItineraryStatus;
}) {
  return prisma.$transaction(async (tx) => {
    if (params.leg.status === "RESERVED" || params.leg.status === "CONFIRMED") {
      await releaseLegInventory(tx, params.leg);
    }

    await tx.itineraryLeg.update({
      where: { id: params.leg.id },
      data: {
        status: "CANCELLED",
        escrowStatus: params.leg.escrowStatus === "HELD" ? "REFUNDED" : "PENDING",
      },
    });

    return tx.itinerary.update({
      where: { id: params.itineraryId },
      data: {
        status: params.nextItineraryStatus,
        refundedAmount: { increment: params.leg.totalPrice },
      },
      include: itineraryInclude,
    });
  });
}
