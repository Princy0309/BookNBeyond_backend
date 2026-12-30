import type { ListingType, Prisma } from "@prisma/client";
import { prisma } from "../../../shared/database/prisma.js";
import type { CreateListingInput, UpdateListingInput, UpdateRoomTypeInput } from "../schemas/listing.schemas.js";

const listingDetailInclude = {
  vendor: {
    select: {
      id: true,
      userId: true,
      businessName: true,
      operatingCity: true,
      kycVerified: true,
    },
  },
  accommodation: {
    include: {
      roomTypes: {
        orderBy: { pricePerNight: "asc" as const },
      },
    },
  },
  bus: {
    include: {
      seats: {
        orderBy: { seatNumber: "asc" as const },
      },
    },
  },
  cab: true,
  tourPackage: true,
} satisfies Prisma.ListingInclude;

export async function findVendorProfileByUserId(userId: string) {
  return prisma.vendorProfile.findUnique({
    where: { userId },
    select: {
      id: true,
      userId: true,
      businessName: true,
      operatingCity: true,
      services: true,
      kycVerified: true,
    },
  });
}

export async function createListing(
  vendorId: string,
  basePrice: number,
  input: CreateListingInput
) {
  const commonData = {
    vendorId,
    type: input.type,
    title: input.title,
    description: input.description,
    city: input.city,
    state: input.state,
    addressLine: input.addressLine,
    latitude: input.latitude,
    longitude: input.longitude,
    basePrice,
    images: input.images,
    isActive: input.isActive,
  };

  if (input.type === "ACCOMMODATION") {
    return prisma.listing.create({
      data: {
        ...commonData,
        accommodation: {
          create: {
            accommodationType: input.accommodationType,
            checkInTime: input.checkInTime,
            checkOutTime: input.checkOutTime,
            amenities: input.amenities,
            roomTypes: {
              create: input.roomTypes,
            },
          },
        },
      },
      include: listingDetailInclude,
    });
  }

  if (input.type === "BUS") {
    return prisma.listing.create({
      data: {
        ...commonData,
        bus: {
          create: {
            operatorName: input.operatorName,
            busType: input.busType,
            sourceCity: input.sourceCity,
            destinationCity: input.destinationCity,
            departureTime: input.departureTime,
            arrivalTime: input.arrivalTime,
            totalSeats: input.seats.length,
            availableSeats: input.seats.length,
            amenities: input.amenities,
            seats: {
              create: input.seats,
            },
          },
        },
      },
      include: listingDetailInclude,
    });
  }

  if (input.type === "CAB") {
    return prisma.listing.create({
      data: {
        ...commonData,
        cab: {
          create: {
            vehicleType: input.vehicleType,
            vehicleModel: input.vehicleModel,
            seatingCapacity: input.seatingCapacity,
            baseFare: input.baseFare,
            perKmRate: input.perKmRate,
            isAvailable: input.isAvailable,
          },
        },
      },
      include: listingDetailInclude,
    });
  }

  return prisma.listing.create({
    data: {
      ...commonData,
      tourPackage: {
        create: {
          sourceCity: input.sourceCity,
          destinationCity: input.destinationCity,
          durationDays: input.durationDays,
          startDate: input.startDate,
          endDate: input.endDate,
          maxGroupSize: input.maxGroupSize,
          pricePerPerson: input.pricePerPerson,
          inclusions: input.inclusions,
          itinerary: input.itinerary as Prisma.InputJsonValue,
        },
      },
    },
    include: listingDetailInclude,
  });
}

export async function findListingById(id: string) {
  return prisma.listing.findUnique({
    where: { id },
    include: listingDetailInclude,
  });
}

export async function findVendorListings(
  vendorId: string,
  filters: {
    type?: ListingType;
    isActive?: boolean;
    page: number;
    limit: number;
  }
) {
  const where: Prisma.ListingWhereInput = {
    vendorId,
    ...(filters.type ? { type: filters.type } : {}),
    ...(filters.isActive !== undefined ? { isActive: filters.isActive } : {}),
  };

  const skip = (filters.page - 1) * filters.limit;

  const [items, total] = await prisma.$transaction([
    prisma.listing.findMany({
      where,
      include: listingDetailInclude,
      orderBy: { createdAt: "desc" },
      skip,
      take: filters.limit,
    }),
    prisma.listing.count({ where }),
  ]);

  return { items, total };
}

export async function updateListingById(
  id: string,
  listingType: ListingType,
  input: UpdateListingInput
) {
  const { isAvailable, ...listingFields } = input;

  return prisma.listing.update({
    where: { id },
    data: {
      ...listingFields,
      ...(listingType === "CAB" && isAvailable !== undefined
        ? { cab: { update: { isAvailable } } }
        : {}),
    },
    include: listingDetailInclude,
  });
}

export async function deleteListingById(id: string) {
  return prisma.listing.delete({
    where: { id },
  });
}

export async function updateRoomTypeById(
  listingId: string,
  accommodationId: string,
  roomId: string,
  input: UpdateRoomTypeInput
) {
  return prisma.$transaction(async (tx) => {
    await tx.roomType.update({
      where: {
        id: roomId,
        accommodationId,
      },
      data: input,
    });

    const roomTypes = await tx.roomType.findMany({
      where: { accommodationId },
      select: { pricePerNight: true },
    });

    const nextBasePrice = Math.min(...roomTypes.map((r) => r.pricePerNight));

    return tx.listing.update({
      where: { id: listingId },
      data: { basePrice: nextBasePrice },
      include: listingDetailInclude,
    });
  });
}
