import { afterAll, beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import { prisma } from "../../../src/shared/database/prisma.js";
import { closeTestConnections, resetDatabase } from "../../helpers/db.helper.js";
import { createTestApp } from "../../helpers/test-app.js";

describe("GET /api/v1/listings/:id/availability (HTTP)", () => {
    const app = createTestApp();

    beforeEach(async () => {
        await resetDatabase();
    });

    afterAll(async () => {
        await closeTestConnections();
    });

    async function seedVendorAndTraveller(kycVerified = true) {
        const vendorUser = await prisma.user.create({
            data: { email: `vendor-http-${Date.now()}-${Math.random()}@example.com`, isVerified: true },
        });
        const vendor = await prisma.vendorProfile.create({
            data: {
                userId: vendorUser.id,
                businessName: "Coastal Retreats",
                phone: "+919876543210",
                operatingCity: "Goa",
                services: ["ACCOMMODATION", "BUS"],
                kycVerified,
            },
        });
        const traveller = await prisma.user.create({
            data: { email: `traveller-http-${Date.now()}-${Math.random()}@example.com`, isVerified: true },
        });
        return { vendor, traveller };
    }

    it("rejects invalid listing UUID and malformed date query params with 400", async () => {
        const badIdRes = await request(app).get("/api/v1/listings/not-a-uuid/availability");
        expect(badIdRes.status).toBe(400);

        const { vendor } = await seedVendorAndTraveller(true);
        const listing = await prisma.listing.create({
            data: {
                vendorId: vendor.id,
                type: "ACCOMMODATION",
                title: "Palm Villa",
                description: "Villa stay",
                city: "Goa",
                state: "Goa",
                basePrice: 2500,
                accommodation: {
                    create: {
                        accommodationType: "VILLA",
                        amenities: [],
                        roomTypes: {
                            create: {
                                name: "Standard",
                                capacity: 2,
                                totalRooms: 5,
                                pricePerNight: 2500,
                                amenities: [],
                            },
                        },
                    },
                },
            },
        });

        const oneDateRes = await request(app).get(
            `/api/v1/listings/${listing.id}/availability?startDate=2026-12-28`
        );
        expect(oneDateRes.status).toBe(400);

        const reversedRes = await request(app).get(
            `/api/v1/listings/${listing.id}/availability?startDate=2026-12-30&endDate=2026-12-28`
        );
        expect(reversedRes.status).toBe(400);

        const missingDatesRes = await request(app).get(`/api/v1/listings/${listing.id}/availability`);
        expect(missingDatesRes.status).toBe(400);
    });

    it("returns 200 with rate-limit headers and live room counts for ACCOMMODATION", async () => {
        const { vendor, traveller } = await seedVendorAndTraveller(true);
        const listing = await prisma.listing.create({
            data: {
                vendorId: vendor.id,
                type: "ACCOMMODATION",
                title: "Palm Villa",
                description: "Villa stay",
                city: "Goa",
                state: "Goa",
                basePrice: 2500,
                accommodation: {
                    create: {
                        accommodationType: "VILLA",
                        amenities: [],
                        roomTypes: {
                            create: {
                                name: "Standard",
                                capacity: 2,
                                totalRooms: 5,
                                pricePerNight: 2500,
                                amenities: [],
                            },
                        },
                    },
                },
            },
            include: { accommodation: { include: { roomTypes: true } } },
        });

        const roomType = listing.accommodation?.roomTypes[0];
        if (!roomType) throw new Error("Expected roomType");

        const itinerary = await prisma.itinerary.create({
            data: { travellerId: traveller.id, title: "Stay", totalAmount: 10000 },
        });
        await prisma.itineraryLeg.create({
            data: {
                itineraryId: itinerary.id,
                listingId: listing.id,
                vendorId: vendor.id,
                order: 1,
                category: "ACCOMMODATION",
                status: "CONFIRMED",
                quantity: 2,
                unitPrice: 5000,
                totalPrice: 10000,
                startDate: new Date("2026-12-28"),
                endDate: new Date("2026-12-30"),
                selectedRoomTypeId: roomType.id,
            },
        });

        const res = await request(app).get(
            `/api/v1/listings/${listing.id}/availability?startDate=2026-12-28&endDate=2026-12-30`
        );

        expect(res.status).toBe(200);
        expect(res.headers["x-ratelimit-limit"]).toBe("120");
        expect(res.body.success).toBe(true);
        expect(res.body.data.availability).toMatchObject({
            listingId: listing.id,
            type: "ACCOMMODATION",
            nights: 2,
            isAvailable: true,
        });
        expect(res.body.data.availability.roomTypes[0]).toMatchObject({
            totalRooms: 5,
            bookedRooms: 2,
            availableRooms: 3,
            totalPriceForStay: 5000,
        });
    });

    it("returns 200 for BUS without dates and 404 for unverified vendor listings", async () => {
        const { vendor: verifiedVendor } = await seedVendorAndTraveller(true);
        const busListing = await prisma.listing.create({
            data: {
                vendorId: verifiedVendor.id,
                type: "BUS",
                title: "Goa Express",
                description: "Sleeper coach",
                city: "Mumbai",
                state: "Maharashtra",
                basePrice: 900,
                bus: {
                    create: {
                        operatorName: "Coastal Bus",
                        busType: "SLEEPER",
                        sourceCity: "Mumbai",
                        destinationCity: "Goa",
                        departureTime: new Date("2026-12-28T21:00:00Z"),
                        arrivalTime: new Date("2026-12-29T08:00:00Z"),
                        totalSeats: 2,
                        availableSeats: 1,
                        amenities: [],
                        seats: {
                            create: [
                                { seatNumber: "1B", price: 900, isBooked: true },
                                { seatNumber: "1A", price: 900, isBooked: false },
                            ],
                        },
                    },
                },
            },
        });

        const busRes = await request(app).get(`/api/v1/listings/${busListing.id}/availability`);
        expect(busRes.status).toBe(200);
        expect(busRes.body.data.availability.availableSeats).toBe(1);
        expect(busRes.body.data.availability.seats[0].seatNumber).toBe("1A");

        const { vendor: unverifiedVendor } = await seedVendorAndTraveller(false);
        const hiddenListing = await prisma.listing.create({
            data: {
                vendorId: unverifiedVendor.id,
                type: "BUS",
                title: "Hidden Bus",
                description: "Not verified",
                city: "Mumbai",
                state: "Maharashtra",
                basePrice: 900,
            },
        });

        const hiddenRes = await request(app).get(`/api/v1/listings/${hiddenListing.id}/availability`);
        expect(hiddenRes.status).toBe(404);
    });
});