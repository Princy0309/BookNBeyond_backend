import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
import * as emailQueue from "../../../src/infrastructure/email/email.queue.js";
import { prisma } from "../../../src/shared/database/prisma.js";
import { expireItineraryIfStillReserved } from "../../../src/modules/itineraries/services/itinerary.service.js";
import { closeTestConnections, resetDatabase } from "../../helpers/db.helper.js";
import { createTestApp } from "../../helpers/test-app.js";

describe("Itinerary hold-expiry (abandoned RESERVED bookings auto-release)", () => {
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

  it("releases the seat and cancels the itinerary when the hold expires before payment", async () => {
    const vendorToken = await registerVerifiedVendor("expiryvendor@example.com");
    const traveller = await registerUser("expirytraveller@example.com");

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
        seats: [{ seatNumber: "L1", seatClass: "SLEEPER", price: 1500 }],
      });
    const busListingId = busRes.body.data.listing.id as string;
    const seatId = busRes.body.data.listing.bus.seats[0].id as string;

    const bookRes = await request(app)
      .post("/api/v1/itineraries")
      .set("Authorization", `Bearer ${traveller.accessToken}`)
      .send({
        title: "Manali Trip",
        legs: [{ listingId: busListingId, quantity: 1, selectedSeatIds: [seatId] }],
      });
    expect(bookRes.status).toBe(201);
    const itineraryId = bookRes.body.data.itinerary.id as string;

    // Simulate the 10-minute alarm going off without the traveller ever paying.
    await expireItineraryIfStillReserved(itineraryId);

    const itinerary = await prisma.itinerary.findUniqueOrThrow({ where: { id: itineraryId } });
    expect(itinerary.status).toBe("CANCELLED");

    const seat = await prisma.busSeat.findUniqueOrThrow({ where: { id: seatId } });
    expect(seat.isBooked).toBe(false);

    const bus = await prisma.busSchedule.findUniqueOrThrow({ where: { listingId: busListingId } });
    expect(bus.availableSeats).toBe(1);

    const secondBookRes = await request(app)
      .post("/api/v1/itineraries")
      .set("Authorization", `Bearer ${traveller.accessToken}`)
      .send({
        title: "Someone Else's Trip",
        legs: [{ listingId: busListingId, quantity: 1, selectedSeatIds: [seatId] }],
      });
    expect(secondBookRes.status).toBe(201);
  });

  it("does nothing if the itinerary was already confirmed before the alarm fired", async () => {
    const vendorToken = await registerVerifiedVendor("confirmedvendor@example.com");
    const traveller = await registerUser("confirmedtraveller@example.com");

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
        seats: [{ seatNumber: "L1", seatClass: "SLEEPER", price: 1500 }],
      });
    const busListingId = busRes.body.data.listing.id as string;
    const seatId = busRes.body.data.listing.bus.seats[0].id as string;

    const bookRes = await request(app)
      .post("/api/v1/itineraries")
      .set("Authorization", `Bearer ${traveller.accessToken}`)
      .send({
        title: "Manali Trip",
        legs: [{ listingId: busListingId, quantity: 1, selectedSeatIds: [seatId] }],
      });
    const itineraryId = bookRes.body.data.itinerary.id as string;

    const confirmRes = await request(app)
      .post(`/api/v1/itineraries/${itineraryId}/confirm`)
      .set("Authorization", `Bearer ${traveller.accessToken}`)
      .send({ paymentRef: "rzp_test_abcdef" });
    expect(confirmRes.status).toBe(200);

    // The alarm fires late, after payment already went through — it must be a safe no-op.
    await expireItineraryIfStillReserved(itineraryId);

    const itinerary = await prisma.itinerary.findUniqueOrThrow({ where: { id: itineraryId } });
    expect(itinerary.status).toBe("CONFIRMED");

    const seat = await prisma.busSeat.findUniqueOrThrow({ where: { id: seatId } });
    expect(seat.isBooked).toBe(true);
  });
});
