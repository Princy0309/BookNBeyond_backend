import type { TrackingMode } from "@prisma/client";
import { AppError } from "../../../shared/errors/app-error.js";
import { emitTrackingEvent } from "../../../shared/socket/io.js";
import * as trackingRepository from "../repositories/tracking.repository.js";
import type {
  AdvanceMilestoneInput,
  CreateTrackingInput,
  UpdateLocationInput,
} from "../schemas/tracking.schemas.js";

const DEFAULT_CAB_CHECKPOINTS = [
  { name: "Driver Assigned", stage: "DRIVER_ASSIGNED" },
  { name: "En Route to Pickup", stage: "EN_ROUTE_TO_PICKUP" },
  { name: "Passenger Picked Up", stage: "PASSENGER_PICKED_UP" },
  { name: "In Transit", stage: "IN_TRANSIT" },
  { name: "Arrived at Drop", stage: "ARRIVED_AT_DROP" },
];

export async function createTrackingSession(
  userId: string,
  input: CreateTrackingInput
) {
  const listing = await trackingRepository.findListingWithVendor(input.listingId);
  if (!listing) {
    throw AppError.notFound("Listing not found", "LISTING_NOT_FOUND");
  }

  if (listing.vendor.userId !== userId) {
    throw AppError.forbidden("You do not own this listing", "FORBIDDEN");
  }

  if (listing.type !== "BUS" && listing.type !== "CAB") {
    throw AppError.badRequest(
      "Tracking is only supported for BUS and CAB listings",
      "UNSUPPORTED_TRACKING_TYPE"
    );
  }

  const mode: TrackingMode = listing.type;
  const rawCheckpoints: NonNullable<CreateTrackingInput["checkpoints"]> | null =
    input.checkpoints && input.checkpoints.length >= 2
      ? input.checkpoints
      : mode === "CAB"
        ? DEFAULT_CAB_CHECKPOINTS.map((c) => ({
            name: c.name,
            stage: c.stage,
          }))
        : null;

  if (!rawCheckpoints) {
    throw AppError.badRequest(
      "Bus tracking requires at least 2 checkpoints",
      "CHECKPOINTS_REQUIRED"
    );
  }

  const checkpoints = rawCheckpoints.map((cp, idx) => ({
    order: idx + 1,
    name: cp.name,
    stage: cp.stage,
    latitude: cp.latitude,
    longitude: cp.longitude,
    scheduledAt: cp.scheduledAt,
    status: "PENDING" as const,
  }));

  return trackingRepository.createTrackingSession({
    listingId: listing.id,
    vendorId: listing.vendorId,
    bookingRef: input.bookingRef,
    mode,
    etaMinutes: input.etaMinutes,
    checkpoints,
  });
}

export async function getTrackingSession(id: string) {
  const session = await trackingRepository.findTrackingById(id);
  if (!session) {
    throw AppError.notFound("Tracking session not found", "TRACKING_NOT_FOUND");
  }
  return session;
}

export async function updateLiveLocation(
  userId: string,
  trackingId: string,
  input: UpdateLocationInput
) {
  const existing = await trackingRepository.findTrackingById(trackingId);
  if (!existing) {
    throw AppError.notFound("Tracking session not found", "TRACKING_NOT_FOUND");
  }

  if (existing.vendor.userId !== userId) {
    throw AppError.forbidden("You do not own this tracking session", "FORBIDDEN");
  }

  if (existing.status === "COMPLETED" || existing.status === "CANCELLED") {
    throw AppError.badRequest(
      "Cannot update location for a completed or cancelled trip",
      "TRACKING_CLOSED"
    );
  }

  const updated = await trackingRepository.updateTrackingLocation(trackingId, {
    currentLat: input.latitude,
    currentLng: input.longitude,
    etaMinutes: input.etaMinutes,
  });

  emitTrackingEvent(trackingId, "tracking:location", {
    trackingId,
    latitude: updated.currentLat,
    longitude: updated.currentLng,
    etaMinutes: updated.etaMinutes,
    updatedAt: updated.updatedAt.toISOString(),
  });

  return updated;
}

export async function advanceMilestone(
  userId: string,
  trackingId: string,
  input: AdvanceMilestoneInput
) {
  const existing = await trackingRepository.findTrackingById(trackingId);
  if (!existing) {
    throw AppError.notFound("Tracking session not found", "TRACKING_NOT_FOUND");
  }

  if (existing.vendor.userId !== userId) {
    throw AppError.forbidden("You do not own this tracking session", "FORBIDDEN");
  }

  if (existing.status === "COMPLETED" || existing.status === "CANCELLED") {
    throw AppError.badRequest(
      "Tracking session is already closed",
      "TRACKING_CLOSED"
    );
  }

  const now = new Date();
  const currentIdx = existing.checkpoints.findIndex((c) => c.status === "CURRENT");
  const nextPendingIdx = existing.checkpoints.findIndex((c) => c.status === "PENDING");

  if (currentIdx === -1 && nextPendingIdx === -1) {
    throw AppError.badRequest("No checkpoints remaining", "NO_CHECKPOINTS_REMAINING");
  }

  const completeCheckpointId =
    currentIdx !== -1 ? existing.checkpoints[currentIdx]!.id : undefined;

  if (nextPendingIdx === -1) {
    const updated = await trackingRepository.advanceTrackingCheckpoint({
      sessionId: trackingId,
      nextStatus: "COMPLETED",
      completedAt: now,
      escrowReleaseReady: true,
      currentLat: input.latitude,
      currentLng: input.longitude,
      etaMinutes: 0,
      completeCheckpointId,
      now,
    });

    emitTrackingEvent(trackingId, "tracking:completed", {
      trackingId,
      status: updated.status,
      completedAt: updated.completedAt?.toISOString(),
      escrowReleaseReady: updated.escrowReleaseReady,
      checkpoints: updated.checkpoints,
    });

    return updated;
  }

  const nextCheckpoint = existing.checkpoints[nextPendingIdx]!;
  const isFinalCheckpoint = nextPendingIdx === existing.checkpoints.length - 1;

  const updated = await trackingRepository.advanceTrackingCheckpoint({
    sessionId: trackingId,
    nextStatus: isFinalCheckpoint ? "COMPLETED" : "IN_PROGRESS",
    startedAt: existing.startedAt ?? now,
    completedAt: isFinalCheckpoint ? now : undefined,
    escrowReleaseReady: isFinalCheckpoint ? true : undefined,
    currentLat: input.latitude ?? nextCheckpoint.latitude ?? undefined,
    currentLng: input.longitude ?? nextCheckpoint.longitude ?? undefined,
    etaMinutes: isFinalCheckpoint ? 0 : input.etaMinutes,
    completeCheckpointId,
    activateCheckpointId: isFinalCheckpoint ? undefined : nextCheckpoint.id,
    now,
  });

  if (isFinalCheckpoint) {
    const finalUpdated = await trackingRepository.advanceTrackingCheckpoint({
      sessionId: trackingId,
      nextStatus: "COMPLETED",
      completedAt: now,
      escrowReleaseReady: true,
      completeCheckpointId: nextCheckpoint.id,
      now,
    });

    emitTrackingEvent(trackingId, "tracking:completed", {
      trackingId,
      status: finalUpdated.status,
      completedAt: finalUpdated.completedAt?.toISOString(),
      escrowReleaseReady: finalUpdated.escrowReleaseReady,
      checkpoints: finalUpdated.checkpoints,
    });

    return finalUpdated;
  }

  emitTrackingEvent(trackingId, "tracking:milestone", {
    trackingId,
    status: updated.status,
    currentCheckpoint: nextCheckpoint,
    checkpoints: updated.checkpoints,
    etaMinutes: updated.etaMinutes,
    latitude: updated.currentLat,
    longitude: updated.currentLng,
  });

  return updated;
}
