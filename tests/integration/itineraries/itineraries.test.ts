import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
import * as emailQueue from "../../../src/infrastructure/email/email.queue.js";
import { prisma } from "../../../src/shared/database/prisma.js";
import { closeTestConnections, resetDatabase } from "../../helpers/db.helper.js";
import { createTestApp } from "../../helpers/test-app.js";

describe("Itineraries & Tour Package Booking (/api/v1/itineraries)", () => {
  const app = createTestApp();

  async function registerUser(email: string) {
    let capturedOtp = "";
    vi.spyOn(emailQueue, "enqueueOtpEmail").mockImplementation(async (data) => {
      capturedOtp = data.otp;
    });

    await request(app).post("/api/v1/auth/register").send({
      email,
      password: "Password123!",
    });

    const verifyRes = await request(app).post("/api/v1/auth/verify-otp").send({
      email,
      otp: capturedOtp,
    });

    return {
      accessToken: verifyRes.body.data.tokens.accessToken as string,
      userId: verifyRes.body.data.user.id as string,
    };
  }

  async function registerVerifiedVendor(email: string) {
    const { accessToken: initialToken, userId } = await registerUser(email);

    const onboardRes = await request(app)
      .post("/api/v1/auth/onboarding/vendor")
      .set("Authorization", `Bearer ${initialToken}`)
      .send({
        businessName: "Beyond Operators",
        phone: "+919876543210",
        operatingCity: "Manali",
        services: ["ACCOMMODATION", "BUS", "CAB", "AGENCY"],
      });

    await prisma.vendorProfile.update({
      where: { userId },
      data: { kycVerified: true },
    });

    return onboardRes.body.data.tokens.accessToken as string;
  }

  beforeEach(async () => {
    await resetDatabase();
    vi.restoreAllMocks();
  });

  afterAll(async () => {
    await closeTestConnections();
  });

  it("books tour packages atomically, enforces capacity, and supports idempotency", async () => {
    const vendorToken = await registerVerifiedVendor("pkgvendor@example.com");
    const traveller = await registerUser("traveller1@example.com");

    const pkgRes = await request(app)
      .post("/api/v1/listings")
      .set("Authorization", `Bearer ${vendorToken}`)
      .send({
        type: "PACKAGE",
        title: "Spiti Valley 5D4N",
        description: "Complete Spiti circuit with stays and transport",
        city: "Spiti",
        state: "Himachal Pradesh",
        sourceCity: "Delhi",
        destinationCity: "Spiti",
        durationDays: 5,
        startDate: "2027-03-10T00:00:00.000Z",
        endDate: "2027-03-14T00:00:00.000Z",
        maxGroupSize: 3,
        pricePerPerson: 10000,
        inclusions: ["Stay", "Meals"],
        itinerary: [{ day: 1, title: "Departure", description: "Overnight bus from Delhi" }],
      });
    const packageListingId = pkgRes.body.data.listing.id as string;

    const bookRes = await request(app)
      .post("/api/v1/itineraries")
      .set("Authorization", `Bearer ${traveller.accessToken}`)
      .send({
        title: "My Spiti Trip",
        idempotencyKey: "spiti-key-1",
        legs: [{ listingId: packageListingId, quantity: 2 }],
      });

    expect(bookRes.status).toBe(201);
    expect(bookRes.body.data.itinerary.totalAmount).toBe(20000);
    expect(bookRes.body.data.itinerary.status).toBe("RESERVED");

    const replayRes = await request(app)
      .post("/api/v1/itineraries")
      .set("Authorization", `Bearer ${traveller.accessToken}`)
      .send({
        title: "My Spiti Trip",
        idempotencyKey: "spiti-key-1",
        legs: [{ listingId: packageListingId, quantity: 2 }],
      });

    expect(replayRes.status).toBe(200);
    expect(replayRes.body.data.itinerary.id).toBe(bookRes.body.data.itinerary.id);

    const overbookRes = await request(app)
      .post("/api/v1/itineraries")
      .set("Authorization", `Bearer ${traveller.accessToken}`)
      .send({
        title: "Second Spiti Trip",
        legs: [{ listingId: packageListingId, quantity: 2 }],
      });

    expect(overbookRes.status).toBe(409);
    expect(overbookRes.body.error.code).toBe("INSUFFICIENT_PACKAGE_CAPACITY");
  });

  it("bundles multi-leg itinerary, prevents double-booking, and handles partial failure swap and leg cancel", async () => {
    const vendorToken = await registerVerifiedVendor("multivendor@example.com");
    const traveller = await registerUser("traveller2@example.com");

    const busRes = await request(app)
      .post("/api/v1/listings")
      .set("Authorization", `Bearer ${vendorToken}`)
      .send({
        type: "BUS",
        title: "Volvo Delhi-Manali",
        description: "Luxury AC sleeper",
        city: "Delhi",
        state: "Delhi",
        operatorName: "Beyond Bus",
        busType: "AC Sleeper",
        sourceCity: "Delhi",
        destinationCity: "Manali",
        departureTime: "2027-02-01T20:00:00.000Z",
        arrivalTime: "2027-02-02T08:00:00.000Z",
        seats: [
          { seatNumber: "L1", seatClass: "SLEEPER", price: 1500 },
          { seatNumber: "L2", seatClass: "SLEEPER", price: 1500 },
        ],
      });
    const busListingId = busRes.body.data.listing.id as string;
    const seat1Id = busRes.body.data.listing.bus.seats[0].id as string;

    const stayRes = await request(app)
      .post("/api/v1/listings")
      .set("Authorization", `Bearer ${vendorToken}`)
      .send({
        type: "ACCOMMODATION",
        title: "Himalayan Inn",
        description: "Boutique mountain stay",
        city: "Manali",
        state: "Himachal Pradesh",
        accommodationType: "Hotel",
        roomTypes: [{ name: "Deluxe", capacity: 2, totalRooms: 5, pricePerNight: 2000 }],
      });
    const stayListingId = stayRes.body.data.listing.id as string;
    const roomTypeId = stayRes.body.data.listing.accommodation.roomTypes[0].id as string;

    const cab1Res = await request(app)
      .post("/api/v1/listings")
      .set("Authorization", `Bearer ${vendorToken}`)
      .send({
        type: "CAB",
        title: "Manali Sedan",
        description: "Local pickup sedan",
        city: "Manali",
        state: "Himachal Pradesh",
        vehicleType: "Sedan",
        seatingCapacity: 4,
        baseFare: 1000,
        perKmRate: 15,
      });
    const cab1ListingId = cab1Res.body.data.listing.id as string;

    const cab2Res = await request(app)
      .post("/api/v1/listings")
      .set("Authorization", `Bearer ${vendorToken}`)
      .send({
        type: "CAB",
        title: "Manali SUV Backup",
        description: "Backup SUV for local transfers",
        city: "Manali",
        state: "Himachal Pradesh",
        vehicleType: "SUV",
        seatingCapacity: 6,
        baseFare: 1800,
        perKmRate: 20,
      });
    const cab2ListingId = cab2Res.body.data.listing.id as string;

    const createRes = await request(app)
      .post("/api/v1/itineraries")
      .set("Authorization", `Bearer ${traveller.accessToken}`)
      .send({
        title: "Delhi to Manali Complete Trip",
        legs: [
          { listingId: busListingId, quantity: 1, selectedSeatIds: [seat1Id] },
          {
            listingId: stayListingId,
            quantity: 1,
            selectedRoomTypeId: roomTypeId,
            startDate: "2027-02-02T12:00:00.000Z",
            endDate: "2027-02-04T12:00:00.000Z",
          },
          {
            listingId: cab1ListingId,
            quantity: 1,
            startDate: "2027-02-02T12:00:00.000Z",
            endDate: "2027-02-02T18:00:00.000Z",
          },
        ],
      });

    expect(createRes.status).toBe(201);
    const itineraryId = createRes.body.data.itinerary.id as string;
    expect(createRes.body.data.itinerary.totalAmount).toBe(1500 + 4000 + 1000);
    expect(createRes.body.data.itinerary.legs).toHaveLength(3);

    const busLegId = createRes.body.data.itinerary.legs[0].id as string;
    const cabLegId = createRes.body.data.itinerary.legs[2].id as string;

    const doubleBookRes = await request(app)
      .post("/api/v1/itineraries")
      .set("Authorization", `Bearer ${traveller.accessToken}`)
      .send({
        title: "Double Book Bus Seat",
        legs: [{ listingId: busListingId, quantity: 1, selectedSeatIds: [seat1Id] }],
      });
    expect(doubleBookRes.status).toBe(409);
    expect(doubleBookRes.body.error.code).toBe("SEATS_UNAVAILABLE");

    const confirmRes = await request(app)
      .post(`/api/v1/itineraries/${itineraryId}/confirm`)
      .set("Authorization", `Bearer ${traveller.accessToken}`)
      .send({ paymentRef: "rzp_test_123456" });
    expect(confirmRes.status).toBe(200);
    expect(confirmRes.body.data.itinerary.status).toBe("CONFIRMED");
    expect(confirmRes.body.data.itinerary.legs[0].escrowStatus).toBe("HELD");

    const failRes = await request(app)
      .post(`/api/v1/itineraries/${itineraryId}/legs/${cabLegId}/fail`)
      .set("Authorization", `Bearer ${traveller.accessToken}`)
      .send({ failureReason: "Driver vehicle breakdown" });
    expect(failRes.status).toBe(200);
    expect(failRes.body.data.itinerary.status).toBe("PARTIALLY_FAILED");

    const swapRes = await request(app)
      .post(`/api/v1/itineraries/${itineraryId}/legs/${cabLegId}/swap`)
      .set("Authorization", `Bearer ${traveller.accessToken}`)
      .send({
        listingId: cab2ListingId,
        quantity: 1,
        startDate: "2027-02-02T12:00:00.000Z",
        endDate: "2027-02-02T18:00:00.000Z",
      });
    expect(swapRes.status).toBe(200);
    expect(swapRes.body.data.itinerary.status).toBe("CONFIRMED");
    expect(swapRes.body.data.itinerary.totalAmount).toBe(1500 + 4000 + 1800);

    const cancelBusRes = await request(app)
      .post(`/api/v1/itineraries/${itineraryId}/legs/${busLegId}/cancel`)
      .set("Authorization", `Bearer ${traveller.accessToken}`);
    expect(cancelBusRes.status).toBe(200);
    expect(cancelBusRes.body.data.itinerary.refundedAmount).toBe(1500);

    const busAfterCancel = await prisma.busSchedule.findUnique({
      where: { listingId: busListingId },
      include: { seats: true },
    });
    expect(busAfterCancel?.availableSeats).toBe(2);
    expect(busAfterCancel?.seats.find((s) => s.id === seat1Id)?.isBooked).toBe(false);
  });

  it("prevents overlapping accommodation and cab bookings while allowing non-overlapping dates", async () => {
    const vendorToken = await registerVerifiedVendor("overlapvendor@example.com");
    const travellerA = await registerUser("traveller-a@example.com");
    const travellerB = await registerUser("traveller-b@example.com");

    const stayRes = await request(app)
      .post("/api/v1/listings")
      .set("Authorization", `Bearer ${vendorToken}`)
      .send({
        type: "ACCOMMODATION",
        title: "Riverside Cabin",
        description: "Single-room boutique cabin",
        city: "Kasol",
        state: "Himachal Pradesh",
        accommodationType: "Homestay",
        roomTypes: [{ name: "Cabin", capacity: 2, totalRooms: 1, pricePerNight: 3000 }],
      });
    const stayId = stayRes.body.data.listing.id as string;
    const roomId = stayRes.body.data.listing.accommodation.roomTypes[0].id as string;

    const cabRes = await request(app)
      .post("/api/v1/listings")
      .set("Authorization", `Bearer ${vendorToken}`)
      .send({
        type: "CAB",
        title: "Kasol Jeep",
        description: "Private 4x4 cab",
        city: "Kasol",
        state: "Himachal Pradesh",
        vehicleType: "SUV",
        seatingCapacity: 4,
        baseFare: 2000,
        perKmRate: 20,
      });
    const cabId = cabRes.body.data.listing.id as string;

    const firstStay = await request(app)
      .post("/api/v1/itineraries")
      .set("Authorization", `Bearer ${travellerA.accessToken}`)
      .send({
        title: "Kasol Trip A",
        legs: [
          {
            listingId: stayId,
            quantity: 1,
            selectedRoomTypeId: roomId,
            startDate: "2027-04-10T14:00:00.000Z",
            endDate: "2027-04-12T11:00:00.000Z",
          },
          {
            listingId: cabId,
            quantity: 1,
            startDate: "2027-04-10T09:00:00.000Z",
            endDate: "2027-04-12T18:00:00.000Z",
          },
        ],
      });
    expect(firstStay.status).toBe(201);

    const overlapStay = await request(app)
      .post("/api/v1/itineraries")
      .set("Authorization", `Bearer ${travellerB.accessToken}`)
      .send({
        title: "Overlapping Stay",
        legs: [
          {
            listingId: stayId,
            quantity: 1,
            selectedRoomTypeId: roomId,
            startDate: "2027-04-11T14:00:00.000Z",
            endDate: "2027-04-13T11:00:00.000Z",
          },
        ],
      });
    expect(overlapStay.status).toBe(409);
    expect(overlapStay.body.error.code).toBe("ROOMS_UNAVAILABLE");

    const overlapCab = await request(app)
      .post("/api/v1/itineraries")
      .set("Authorization", `Bearer ${travellerB.accessToken}`)
      .send({
        title: "Overlapping Cab",
        legs: [
          {
            listingId: cabId,
            quantity: 1,
            startDate: "2027-04-11T10:00:00.000Z",
            endDate: "2027-04-13T10:00:00.000Z",
          },
        ],
      });
    expect(overlapCab.status).toBe(409);
    expect(overlapCab.body.error.code).toBe("CAB_UNAVAILABLE");

    const nextDayBooking = await request(app)
      .post("/api/v1/itineraries")
      .set("Authorization", `Bearer ${travellerB.accessToken}`)
      .send({
        title: "Non-Overlapping Kasol Trip",
        legs: [
          {
            listingId: stayId,
            quantity: 1,
            selectedRoomTypeId: roomId,
            startDate: "2027-04-12T14:00:00.000Z",
            endDate: "2027-04-14T11:00:00.000Z",
          },
          {
            listingId: cabId,
            quantity: 1,
            startDate: "2027-04-12T18:00:00.000Z",
            endDate: "2027-04-14T18:00:00.000Z",
          },
        ],
      });
    expect(nextDayBooking.status).toBe(201);
  });
});
