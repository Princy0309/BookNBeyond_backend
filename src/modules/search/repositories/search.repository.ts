import type { ListingType, Prisma } from "@prisma/client";
import { prisma } from "../../../shared/database/prisma.js";
import type { SearchQuery } from "../schemas/search.schemas.js";

const searchListingInclude = {
  vendor: {
    select: {
      id: true,
      businessName: true,
      operatingCity: true,
    },
  },
  accommodation: {
    include: {
      roomTypes: {
        orderBy: { pricePerNight: "asc" as const },
      },
    },
  },
  bus: true,
  cab: true,
  tourPackage: true,
} satisfies Prisma.ListingInclude;

function getDayBounds(date: Date): { start: Date; end: Date } {
  const start = new Date(date);
  start.setUTCHours(0, 0, 0, 0);
  const end = new Date(date);
  end.setUTCHours(23, 59, 59, 999);
  return { start, end };
}

function buildOrderBy(
  sortBy: SearchQuery["sortBy"]
): Prisma.ListingOrderByWithRelationInput[] {
  switch (sortBy) {
    case "price_asc":
      return [{ basePrice: "asc" }, { ratingAvg: "desc" }];
    case "price_desc":
      return [{ basePrice: "desc" }, { ratingAvg: "desc" }];
    case "newest":
      return [{ createdAt: "desc" }];
    case "rating_desc":
    default:
      return [{ ratingAvg: "desc" }, { reviewCount: "desc" }, { basePrice: "asc" }];
  }
}

function buildWhereForType(
  type: ListingType,
  query: SearchQuery
): Prisma.ListingWhereInput {
  const priceFilter: Prisma.IntFilter | undefined =
    query.minPrice !== undefined || query.maxPrice !== undefined
      ? {
          ...(query.minPrice !== undefined ? { gte: query.minPrice } : {}),
          ...(query.maxPrice !== undefined ? { lte: query.maxPrice } : {}),
        }
      : undefined;

  const baseWhere: Prisma.ListingWhereInput = {
    type,
    isActive: true,
    vendor: { kycVerified: true },
    ...(priceFilter ? { basePrice: priceFilter } : {}),
    ...(query.minRating !== undefined ? { ratingAvg: { gte: query.minRating } } : {}),
    ...(query.q
      ? {
          OR: [
            { title: { contains: query.q, mode: "insensitive" } },
            { description: { contains: query.q, mode: "insensitive" } },
            { city: { contains: query.q, mode: "insensitive" } },
          ],
        }
      : {}),
  };

  if (type === "ACCOMMODATION") {
    return {
      ...baseWhere,
      ...(query.destination
        ? { city: { contains: query.destination, mode: "insensitive" } }
        : {}),
      ...(query.guests
        ? {
            accommodation: {
              roomTypes: {
                some: {
                  capacity: { gte: query.guests },
                  totalRooms: { gt: 0 },
                },
              },
            },
          }
        : {}),
    };
  }

  if (type === "BUS") {
    const dayBounds = query.date ? getDayBounds(query.date) : null;
    return {
      ...baseWhere,
      bus: {
        availableSeats: { gte: query.guests ?? 1 },
        ...(query.source
          ? { sourceCity: { contains: query.source, mode: "insensitive" } }
          : {}),
        ...(query.destination
          ? { destinationCity: { contains: query.destination, mode: "insensitive" } }
          : {}),
        ...(dayBounds
          ? {
              departureTime: {
                gte: dayBounds.start,
                lte: dayBounds.end,
              },
            }
          : {}),
      },
    };
  }

  if (type === "CAB") {
    const cityTerm = query.destination ?? query.source;
    return {
      ...baseWhere,
      ...(cityTerm ? { city: { contains: cityTerm, mode: "insensitive" } } : {}),
      cab: {
        isAvailable: true,
        ...(query.guests ? { seatingCapacity: { gte: query.guests } } : {}),
      },
    };
  }

  const dayBounds = query.date ? getDayBounds(query.date) : null;
  return {
    ...baseWhere,
    tourPackage: {
      ...(query.source
        ? { sourceCity: { contains: query.source, mode: "insensitive" } }
        : {}),
      ...(query.destination
        ? { destinationCity: { contains: query.destination, mode: "insensitive" } }
        : {}),
      ...(query.guests ? { maxGroupSize: { gte: query.guests } } : {}),
      ...(dayBounds
        ? {
            startDate: { lte: dayBounds.end },
            endDate: { gte: dayBounds.start },
          }
        : {}),
    },
  };
}

export async function searchListingsByType(
  type: ListingType,
  query: SearchQuery,
  pagination: { page: number; limit: number }
) {
  const where = buildWhereForType(type, query);
  const orderBy = buildOrderBy(query.sortBy);
  const skip = (pagination.page - 1) * pagination.limit;

  const [items, total] = await prisma.$transaction([
    prisma.listing.findMany({
      where,
      include: searchListingInclude,
      orderBy,
      skip,
      take: pagination.limit,
    }),
    prisma.listing.count({ where }),
  ]);

  if (type === "PACKAGE" && query.guests) {
    const availableItems = items.filter(
      (item) =>
        item.tourPackage &&
        item.tourPackage.maxGroupSize - item.tourPackage.bookedCount >= query.guests!
    );
    return { items: availableItems, total: availableItems.length };
  }

  return { items, total };
}
