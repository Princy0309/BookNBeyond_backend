import type { LegCategory, LegStatus, Prisma } from "@prisma/client";
import { prisma } from "../../../shared/database/prisma.js";

const vendorBookingInclude = {
  listing: {
    select: {
      id: true,
      title: true,
      type: true,
      city: true,
      state: true,
    },
  },
  itinerary: {
    select: {
      id: true,
      title: true,
      status: true,
      createdAt: true,
      traveller: {
        select: {
          id: true,
          name: true,
          email: true,
          phone: true,
        },
      },
    },
  },
} satisfies Prisma.ItineraryLegInclude;

export async function findVendorProfileByUserId(userId: string) {
  return prisma.vendorProfile.findUnique({
    where: { userId },
    select: {
      id: true,
      userId: true,
      businessName: true,
    },
  });
}

export async function findVendorBookingLegs(
  vendorId: string,
  filters: {
    status?: LegStatus;
    category?: LegCategory;
    page: number;
    limit: number;
  }
) {
  const where: Prisma.ItineraryLegWhereInput = {
    vendorId,
    ...(filters.status ? { status: filters.status } : {}),
    ...(filters.category ? { category: filters.category } : {}),
  };

  const skip = (filters.page - 1) * filters.limit;

  const [items, total] = await prisma.$transaction([
    prisma.itineraryLeg.findMany({
      where,
      include: vendorBookingInclude,
      orderBy: { createdAt: "desc" },
      skip,
      take: filters.limit,
    }),
    prisma.itineraryLeg.count({ where }),
  ]);

  return { items, total };
}

export async function findBookingLegById(legId: string) {
  return prisma.itineraryLeg.findUnique({
    where: { id: legId },
    include: vendorBookingInclude,
  });
}

export async function completeBookingLeg(
  legId: string,
  itineraryId: string,
  nextEscrowStatus: string
) {
  return prisma.$transaction(async (tx) => {
    const updatedLeg = await tx.itineraryLeg.update({
      where: { id: legId },
      data: {
        status: "COMPLETED",
        escrowStatus: nextEscrowStatus,
      },
      include: vendorBookingInclude,
    });

    const activeIncompleteCount = await tx.itineraryLeg.count({
      where: {
        itineraryId,
        status: {
          notIn: ["COMPLETED", "CANCELLED", "SWAPPED"],
        },
      },
    });

    if (activeIncompleteCount === 0) {
      await tx.itinerary.update({
        where: { id: itineraryId },
        data: { status: "COMPLETED" },
      });
    }

    return updatedLeg;
  });
}
