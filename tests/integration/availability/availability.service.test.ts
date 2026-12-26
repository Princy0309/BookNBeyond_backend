import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "../../../src/shared/database/prisma.js";
import { getListingAvailability } from "../../../src/modules/availability/services/availability.service.js";
import { closeTestConnections, resetDatabase } from "../../helpers/db.helper.js";

describe("availability.service", () => {
    beforeEach(async () => {
        await resetDatabase();
    });

    afterAll(async () => {
        await closeTestConnections();
    });

    async function seedVendorAndTraveller(kycVerified = true) {
        const vendorUser = await prisma.user.create({
            data: { email: `vendor-${Date.now()}-${Math.random()}@example.com`, isVerified: true },
        });
        const vendor = await prisma.vendorProfile.create({
            data: {
                userId: vendorUser.id,
                businessName: "Goa Stays & Travels",
                phone: "+919876543210",
                operatingCity: "Goa",
                services: ["ACCOMMODATION", "BUS", "CAB", "AGENCY"],
                kycVerified,
            },
        });
        const traveller = await prisma.user.create({
            data: { email: `traveller-${Date.now()}-${Math.random()}@example.com`, isVerified: true },
        });
        return { vendor, traveller };
    }

    it("hides inactive or unverified vendor listings with 404", async () => {
        const { vendor } = await seedVendorAndTraveller(false);
        const listing = await prisma.listing.create({
            data: {
                vendorId: vendor.id,
                type: "PACKAGE",
                title: "Hidden Package",
                description: "Unverified vendor listing",
                city: "Goa",
                state: "Goa",
                basePrice: 5000,
                tourPackage: {
                    create: {
                        sourceCity: "Delhi",
                        destinationCity: "Goa",
                        durationDays: 3,
                        startDate: new Date("2026-12-28"),
                        endDate: new Date("2026-12-31"),
                        maxGroupSize: 10,
                        pricePerPerson: 5000,
                        inclusions: ["Hotel"],
                        itinerary: [],
                    },
                },
            },
        });

        await expect(getListingAvailability(listing.id, {})).rejects.toMatchObject({
            statusCode: 404,
            code: "LISTING_NOT_FOUND",
        });
    });

    it("computes accommodation room availability across overlapping dates, boundary handoff, and cancelled/failed legs", async () => {
        const { vendor, traveller } = await seedVendorAndTraveller(true);
        const listing = await prisma.listing.create({
            data: {
                vendorId: vendor.id,
                type: "ACCOMMODATION",
                title: "Goa Beach Resort",
                description: "Beachfront property",
                city: "Goa",
                state: "Goa",
                basePrice: 2000,
                accommodation: {
                    create: {
                        accommodationType: "RESORT",
                        amenities: ["WiFi"],
                        roomTypes: {
                            create: {
                                name: "Deluxe Room",
                                capacity: 2,
                                totalRooms: 5,
                                pricePerNight: 2000,
                                amenities: ["AC"],
                            },
                        },
                    },
                },
            },
            include: { accommodation: { include: { roomTypes: true } } },
        });

        const roomType = listing.accommodation?.roomTypes[0];
        if (!roomType) throw new Error("Expected seeded roomType");

        const itinerary = await prisma.itinerary.create({
            data: { travellerId: traveller.id, title: "Goa Trip", totalAmount: 10000 },
        });

        await prisma.itineraryLeg.createMany({
            data: [
                {
                    itineraryId: itinerary.id,
                    listingId: listing.id,
                    vendorId: vendor.id,
                    order: 1,
                    category: "ACCOMMODATION",
                    status: "CONFIRMED",
                    quantity: 2,
                    unitPrice: 4000,
                    totalPrice: 8000,
                    startDate: new Date("2026-12-28T14:00:00Z"),
                    endDate: new Date("2026-12-30T11:00:00Z"),
                    selectedRoomTypeId: roomType.id,
                },
                {
                    itineraryId: itinerary.id,
                    listingId: listing.id,
                    vendorId: vendor.id,
                    order: 2,
                    category: "ACCOMMODATION",
                    status: "RESERVED",
                    quantity: 1,
                    unitPrice: 4000,
                    totalPrice: 4000,
                    startDate: new Date("2026-12-29T00:00:00Z"),
                    endDate: new Date("2026-12-31T00:00:00Z"),
                    selectedRoomTypeId: roomType.id,
                },
                {
                    itineraryId: itinerary.id,
                    listingId: listing.id,
                    vendorId: vendor.id,
                    order: 3,
                    category: "ACCOMMODATION",
                    status: "CANCELLED",
                    quantity: 2,
                    unitPrice: 4000,
                    totalPrice: 8000,
                    startDate: new Date("2026-12-28T00:00:00Z"),
                    endDate: new Date("2026-12-30T00:00:00Z"),
                    selectedRoomTypeId: roomType.id,
                },
                {
                    itineraryId: itinerary.id,
                    listingId: listing.id,
                    vendorId: vendor.id,
                    order: 4,
                    category: "ACCOMMODATION",
                    status: "FAILED",
                    quantity: 1,
                    unitPrice: 4000,
                    totalPrice: 4000,
                    startDate: new Date("2026-12-28T00:00:00Z"),
                    endDate: new Date("2026-12-30T00:00:00Z"),
                    selectedRoomTypeId: roomType.id,
                },
            ],
        });

        // Missing dates rejected
        await expect(getListingAvailability(listing.id, {})).rejects.toMatchObject({
            statusCode: 400,
            code: "DATES_REQUIRED",
        });

        // Dec 28-30 overlaps both CONFIRMED (2) and RESERVED (1) = 3 booked, 2 left
        const res1 = await getListingAvailability(listing.id, {
            startDate: new Date("2026-12-28"),
            endDate: new Date("2026-12-30"),
        });
        expect(res1.type).toBe("ACCOMMODATION");
        if (res1.type !== "ACCOMMODATION") throw new Error("Expected ACCOMMODATION");
        expect(res1.nights).toBe(2);
        expect(res1.isAvailable).toBe(true);
        expect(res1.roomTypes[0]).toMatchObject({
            totalRooms: 5,
            bookedRooms: 3,
            availableRooms: 2,
            totalPriceForStay: 4000,
        });

        // Dec 30-Jan 1: Dec 28-30 checkout handoff does NOT clash; only Dec 29-31 (1 room) clashes
        const res2 = await getListingAvailability(listing.id, {
            startDate: new Date("2026-12-30"),
            endDate: new Date("2027-01-01"),
        });
        if (res2.type !== "ACCOMMODATION") throw new Error("Expected ACCOMMODATION");
        expect(res2.roomTypes[0]).toMatchObject({
            bookedRooms: 1,
            availableRooms: 4,
        });
    });

    it("returns sorted seat map for BUS without requiring query dates", async () => {
        const { vendor } = await seedVendorAndTraveller(true);
        const listing = await prisma.listing.create({
            data: {
                vendorId: vendor.id,
                type: "BUS",
                title: "Delhi to Manali Volvo",
                description: "Overnight bus",
                city: "Delhi",
                state: "Delhi",
                basePrice: 1200,
                bus: {
                    create: {
                        operatorName: "Himalayan Travels",
                        busType: "VOLVO_AC",
                        sourceCity: "Delhi",
                        destinationCity: "Manali",
                        departureTime: new Date("2026-12-28T20:00:00Z"),
                        arrivalTime: new Date("2026-12-29T08:00:00Z"),
                        totalSeats: 2,
                        availableSeats: 1,
                        amenities: ["Charging"],
                        seats: {
                            create: [
                                { seatNumber: "1B", seatClass: "WINDOW", price: 1200, isBooked: true },
                                { seatNumber: "1A", seatClass: "WINDOW", price: 1200, isBooked: false },
                            ],
                        },
                    },
                },
            },
        });

        const res = await getListingAvailability(listing.id, {});
        if (res.type !== "BUS") throw new Error("Expected BUS");
        expect(res.isAvailable).toBe(true);
        expect(res.availableSeats).toBe(1);
        expect(res.seats.map((s) => ({ seatNumber: s.seatNumber, isBooked: s.isBooked }))).toEqual([
            { seatNumber: "1A", isBooked: false },
            { seatNumber: "1B", isBooked: true },
        ]);
    });

    it("checks date-range conflicts for CAB and remaining slots for PACKAGE", async () => {
        const { vendor, traveller } = await seedVendorAndTraveller(true);

        const cabListing = await prisma.listing.create({
            data: {
                vendorId: vendor.id,
                type: "CAB",
                title: "Innova Crysta",
                description: "AC SUV",
                city: "Goa",
                state: "Goa",
                basePrice: 2500,
                cab: {
                    create: {
                        vehicleType: "SUV",
                        vehicleModel: "Innova Crysta",
                        seatingCapacity: 6,
                        baseFare: 2500,
                        perKmRate: 18,
                        isAvailable: true,
                    },
                },
            },
        });

        const itinerary = await prisma.itinerary.create({
            data: { travellerId: traveller.id, title: "Cab Trip", totalAmount: 2500 },
        });
        await prisma.itineraryLeg.create({
            data: {
                itineraryId: itinerary.id,
                listingId: cabListing.id,
                vendorId: vendor.id,
                order: 1,
                category: "CAB",
                status: "RESERVED",
                quantity: 1,
                unitPrice: 2500,
                totalPrice: 2500,
                startDate: new Date("2026-12-28"),
                endDate: new Date("2026-12-30"),
            },
        });

        const cabDuring = await getListingAvailability(cabListing.id, {
            startDate: new Date("2026-12-29"),
            endDate: new Date("2026-12-30"),
        });
        expect(cabDuring.isAvailable).toBe(false);

        const cabAfter = await getListingAvailability(cabListing.id, {
            startDate: new Date("2026-12-30"),
            endDate: new Date("2026-12-31"),
        });
        expect(cabAfter.isAvailable).toBe(true);

        const pkgListing = await prisma.listing.create({
            data: {
                vendorId: vendor.id,
                type: "PACKAGE",
                title: "Manali 4D",
                description: "Group tour",
                city: "Manali",
                state: "Himachal Pradesh",
                basePrice: 8000,
                tourPackage: {
                    create: {
                        sourceCity: "Delhi",
                        destinationCity: "Manali",
                        durationDays: 4,
                        startDate: new Date("2026-12-28"),
                        endDate: new Date("2027-01-01"),
                        maxGroupSize: 10,
                        bookedCount: 7,
                        pricePerPerson: 8000,
                        inclusions: ["Stay"],
                        itinerary: [],
                    },
                },
            },
        });

        const pkgRes = await getListingAvailability(pkgListing.id, {});
        if (pkgRes.type !== "PACKAGE") throw new Error("Expected PACKAGE");
        expect(pkgRes.isAvailable).toBe(true);
        expect(pkgRes.remainingSlots).toBe(3);
    });
});