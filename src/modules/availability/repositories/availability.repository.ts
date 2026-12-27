import { prisma } from "../../../shared/database/prisma.js";

//Fetch a listing with its inventory pools and vendor KYC verification flag. */
export async function findListingWithInventory(listingId: string) {
    return prisma.listing.findUnique({
        where: { id: listingId },
        include: {
            vendor: {
                select: {
                    id: true,
                    kycVerified: true,
                },
            },
            accommodation: {
                include: {
                    roomTypes: {
                        orderBy: { pricePerNight: "asc" },
                    },
                },
            },
            bus: {
                include: {
                    seats: {
                        orderBy: { seatNumber: "asc" },
                    },
                },
            },
            cab: true,
            tourPackage: true,
        },
    });
}

//Fetch active reserved or confirmed legs for a listing to calculate date-range occupancy. */
export async function findActiveLegsForListing(listingId: string) {
    return prisma.itineraryLeg.findMany({
        where: {
            listingId,
            status: { in: ["RESERVED", "CONFIRMED"] },
        },
        select: {
            id: true,
            quantity: true,
            startDate: true,
            endDate: true,
            selectedRoomTypeId: true,
        },
    });
}