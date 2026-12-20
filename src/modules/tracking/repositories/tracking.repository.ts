import type { CheckpointStatus, Prisma, TrackingMode, TrackingStatus } from "@prisma/client";
import { prisma } from "../../../shared/database/prisma.js";

const trackingInclude = {
  listing: {
    select: {
      id: true,
      title: true,
      type: true,
      city: true,
    },
  },
  vendor: {
    select: {
      id: true,
      userId: true,
      businessName: true,
    },
  },
  checkpoints: {
    orderBy: { order: "asc" as const },
  },
} satisfies Prisma.TrackingSessionInclude;

export async function findListingWithVendor(listingId: string) {
  return prisma.listing.findUnique({
    where: { id: listingId },
    select: {
      id: true,
      type: true,
      vendorId: true,
      isActive: true,
      vendor: {
        select: {
          id: true,
          userId: true,
          kycVerified: true,
        },
      },
    },
  });
}

export async function createTrackingSession(data: {
  listingId: string;
  vendorId: string;
  bookingRef?: string;
  mode: TrackingMode;
  etaMinutes?: number;
  checkpoints: Array<{
    order: number;
    name: string;
    stage: string;
    latitude?: number;
    longitude?: number;
    scheduledAt?: Date;
    status: CheckpointStatus;
  }>;
}) {
  return prisma.trackingSession.create({
    data: {
      listingId: data.listingId,
      vendorId: data.vendorId,
      bookingRef: data.bookingRef,
      mode: data.mode,
      etaMinutes: data.etaMinutes,
      checkpoints: {
        create: data.checkpoints,
      },
    },
    include: trackingInclude,
  });
}

export async function findTrackingById(id: string) {
  return prisma.trackingSession.findUnique({
    where: { id },
    include: trackingInclude,
  });
}

export async function updateTrackingLocation(
  id: string,
  data: {
    currentLat: number;
    currentLng: number;
    etaMinutes?: number;
  }
) {
  return prisma.trackingSession.update({
    where: { id },
    data: {
      currentLat: data.currentLat,
      currentLng: data.currentLng,
      ...(data.etaMinutes !== undefined ? { etaMinutes: data.etaMinutes } : {}),
    },
    include: trackingInclude,
  });
}

export async function advanceTrackingCheckpoint(params: {
  sessionId: string;
  nextStatus: TrackingStatus;
  startedAt?: Date;
  completedAt?: Date;
  escrowReleaseReady?: boolean;
  currentLat?: number;
  currentLng?: number;
  etaMinutes?: number;
  completeCheckpointId?: string;
  activateCheckpointId?: string;
  now: Date;
}) {
  return prisma.$transaction(async (tx) => {
    if (params.completeCheckpointId) {
      await tx.trackingCheckpoint.update({
        where: { id: params.completeCheckpointId },
        data: {
          status: "COMPLETED",
          reachedAt: params.now,
        },
      });
    }

    if (params.activateCheckpointId) {
      await tx.trackingCheckpoint.update({
        where: { id: params.activateCheckpointId },
        data: {
          status: "CURRENT",
          reachedAt: params.now,
        },
      });
    }

    return tx.trackingSession.update({
      where: { id: params.sessionId },
      data: {
        status: params.nextStatus,
        ...(params.startedAt ? { startedAt: params.startedAt } : {}),
        ...(params.completedAt ? { completedAt: params.completedAt } : {}),
        ...(params.escrowReleaseReady !== undefined
          ? { escrowReleaseReady: params.escrowReleaseReady }
          : {}),
        ...(params.currentLat !== undefined ? { currentLat: params.currentLat } : {}),
        ...(params.currentLng !== undefined ? { currentLng: params.currentLng } : {}),
        ...(params.etaMinutes !== undefined ? { etaMinutes: params.etaMinutes } : {}),
      },
      include: trackingInclude,
    });
  });
}
