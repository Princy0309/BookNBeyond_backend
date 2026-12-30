import type { ItineraryStatus } from "@prisma/client";
import { AppError } from "../../../shared/errors/app-error.js";
import * as itineraryRepository from "../repositories/itinerary.repository.js";
import type {
  ConfirmItineraryInput,
  CreateItineraryInput,
  FailLegInput,
  ListItinerariesQuery,
  SwapLegInput,
} from "../schemas/itinerary.schemas.js";
import { emitListingAvailabilityChanged } from "../../../shared/socket/io.js";
import { getListingAvailability } from "../../availability/services/availability.service.js";
import { enqueueHoldExpiry } from "../jobs/hold-expiry.queue.js";

async function broadcastAvailability(
  listingId: string,
  startDate: Date | null,
  endDate: Date | null
): Promise<void> {
  try {
    const availability = await getListingAvailability(listingId, {
      startDate: startDate ?? undefined,
      endDate: endDate ?? undefined,
    });
    emitListingAvailabilityChanged(listingId, availability);
  } catch {
    // Broadcasting is a best-effort side effect — never fail a booking because a broadcast failed.
  }
}

export async function createItinerary(
  travellerId: string,
  input: CreateItineraryInput
) {
  if (input.idempotencyKey) {
    const existing = await itineraryRepository.findByIdempotencyKey(
      travellerId,
      input.idempotencyKey
    );
    if (existing) {
      return { itinerary: existing, isReplay: true };
    }
  }

  const itinerary = await itineraryRepository.createItineraryWithLegs({
    travellerId,
    title: input.title,
    idempotencyKey: input.idempotencyKey,
    legs: input.legs,
  });

  for (const leg of itinerary.legs) {
    await broadcastAvailability(leg.listing.id, leg.startDate, leg.endDate);
  }

  await enqueueHoldExpiry(itinerary.id);

  return { itinerary, isReplay: false };
}

export async function expireItineraryIfStillReserved(itineraryId: string): Promise<void> {
  const itinerary = await itineraryRepository.expireReservedItinerary(itineraryId);
  if (!itinerary) {
    return;
  }

  for (const leg of itinerary.legs) {
    if (leg.status === "RESERVED") {
      await broadcastAvailability(leg.listing.id, leg.startDate, leg.endDate);
    }
  }
}

export async function getTravellerItineraries(
  travellerId: string,
  query: ListItinerariesQuery
) {
  const { items, total } = await itineraryRepository.findTravellerItineraries(
    travellerId,
    {
      status: query.status,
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

export async function getItineraryById(userId: string, itineraryId: string) {
  const itinerary = await itineraryRepository.findItineraryById(itineraryId);
  if (!itinerary) {
    throw AppError.notFound("Itinerary not found", "ITINERARY_NOT_FOUND");
  }
  if (itinerary.travellerId !== userId) {
    throw AppError.forbidden("You do not own this itinerary", "FORBIDDEN");
  }
  return itinerary;
}

export async function confirmItinerary(
  userId: string,
  itineraryId: string,
  input: ConfirmItineraryInput
) {
  const itinerary = await getItineraryById(userId, itineraryId);

  if (itinerary.status !== "RESERVED") {
    throw AppError.badRequest(
      `Cannot confirm itinerary in ${itinerary.status} status`,
      "INVALID_ITINERARY_STATUS"
    );
  }

  if (itinerary.expiresAt && itinerary.expiresAt <= new Date()) {
    throw AppError.conflict(
      "Itinerary hold has expired. Please start a new booking.",
      "HOLD_EXPIRED"
    );
  }

  return itineraryRepository.confirmItineraryById(itineraryId, input.paymentRef);
}

export async function failLeg(
  userId: string,
  itineraryId: string,
  legId: string,
  input: FailLegInput
) {
  const itinerary = await getItineraryById(userId, itineraryId);
  const leg = itinerary.legs.find((l) => l.id === legId);

  if (!leg) {
    throw AppError.notFound("Itinerary leg not found", "LEG_NOT_FOUND");
  }

  if (leg.status !== "RESERVED" && leg.status !== "CONFIRMED") {
    throw AppError.badRequest(
      `Cannot mark leg failed in ${leg.status} status`,
      "INVALID_LEG_STATUS"
    );
  }

  const result = await itineraryRepository.markLegFailed({
    itineraryId,
    leg,
    failureReason: input.failureReason,
  });

  await broadcastAvailability(leg.listing.id, leg.startDate, leg.endDate);

  return result;
}

export async function swapLeg(
  userId: string,
  itineraryId: string,
  legId: string,
  input: SwapLegInput
) {
  const itinerary = await getItineraryById(userId, itineraryId);
  const failedLeg = itinerary.legs.find((l) => l.id === legId);

  if (!failedLeg) {
    throw AppError.notFound("Itinerary leg not found", "LEG_NOT_FOUND");
  }

  if (failedLeg.status !== "FAILED") {
    throw AppError.badRequest(
      "Only a FAILED leg can be swapped",
      "LEG_NOT_FAILED"
    );
  }

  const remainingFailedCount = itinerary.legs.filter(
    (l) => l.id !== legId && l.status === "FAILED"
  ).length;

  const wasConfirmed =
    Boolean(itinerary.paymentRef) ||
    itinerary.legs.some((l) => l.id !== legId && l.status === "CONFIRMED");

  const result = await itineraryRepository.swapFailedLeg({
    itineraryId,
    failedLegId: failedLeg.id,
    failedLegOrder: failedLeg.order,
    wasConfirmed,
    replacementInput: input,
    remainingFailedCount,
    currentTotalAmount: itinerary.totalAmount,
    failedLegTotalPrice: failedLeg.totalPrice,
  });

  await broadcastAvailability(failedLeg.listing.id, failedLeg.startDate, failedLeg.endDate);
  await broadcastAvailability(input.listingId, input.startDate ?? null, input.endDate ?? null);

  return result;
}

export async function cancelLeg(
  userId: string,
  itineraryId: string,
  legId: string
) {
  const itinerary = await getItineraryById(userId, itineraryId);
  const leg = itinerary.legs.find((l) => l.id === legId);

  if (!leg) {
    throw AppError.notFound("Itinerary leg not found", "LEG_NOT_FOUND");
  }

  if (leg.status === "CANCELLED" || leg.status === "SWAPPED" || leg.status === "COMPLETED") {
    throw AppError.badRequest(
      `Cannot cancel leg in ${leg.status} status`,
      "INVALID_LEG_STATUS"
    );
  }

  const remainingActiveLegs = itinerary.legs.filter(
    (l) =>
      l.id !== legId &&
      l.status !== "CANCELLED" &&
      l.status !== "SWAPPED"
  );

  const hasRemainingFailed = remainingActiveLegs.some((l) => l.status === "FAILED");
  let nextItineraryStatus: ItineraryStatus = itinerary.status;
  if (remainingActiveLegs.length === 0) {
    nextItineraryStatus = "CANCELLED";
  } else if (hasRemainingFailed) {
    nextItineraryStatus = "PARTIALLY_FAILED";
  } else if (itinerary.status === "PARTIALLY_FAILED") {
    nextItineraryStatus = itinerary.paymentRef ? "CONFIRMED" : "RESERVED";
  }

  const result = await itineraryRepository.cancelSingleLeg({
    itineraryId,
    leg,
    nextItineraryStatus,
  });

  await broadcastAvailability(leg.listing.id, leg.startDate, leg.endDate);

  return result;
}