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

  return { itinerary, isReplay: false };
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

  return itineraryRepository.markLegFailed({
    itineraryId,
    leg,
    failureReason: input.failureReason,
  });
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

  return itineraryRepository.swapFailedLeg({
    itineraryId,
    failedLegId: failedLeg.id,
    failedLegOrder: failedLeg.order,
    wasConfirmed,
    replacementInput: input,
    remainingFailedCount,
    currentTotalAmount: itinerary.totalAmount,
    failedLegTotalPrice: failedLeg.totalPrice,
  });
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

  return itineraryRepository.cancelSingleLeg({
    itineraryId,
    leg,
    nextItineraryStatus,
  });
}
