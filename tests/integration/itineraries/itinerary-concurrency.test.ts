import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
import * as emailQueue from "../../../src/infrastructure/email/email.queue.js";
import { prisma } from "../../../src/shared/database/prisma.js";
import { closeTestConnections, resetDatabase } from "../../helpers/db.helper.js";
import { createTestApp } from "../../helpers/test-app.js";

describe("Itinerary booking concurrency (row-locking under real races)", () => {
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

  it("allows only one of two simultaneous bookings for the last room of a given type", async () => {
    const vendorToken = await registerVerifiedVendor("racevendor@example.com");
    const travellerA = await registerUser("racetravellerA@example.com");
    const travellerB = await registerUser("racetravellerB@example.com");

    const stayRes = await request(app)
      .post("/api/v1/listings")
      .set("Authorization", `Bearer ${vendorToken}`)
      .send({
        type: "ACCOMMODATION",
        title: "Last Room Inn",
        description: "Only one deluxe room left",
        city: "Manali",
        state: "Himachal Pradesh",
        accommodationType: "Hotel",
        roomTypes: [{ name: "Deluxe", capacity: 2, totalRooms: 1, pricePerNight: 2000 }],
      });
    const stayListingId = stayRes.body.data.listing.id as string;
    const roomTypeId = stayRes.body.data.listing.accommodation.roomTypes[0].id as string;

    const bookingPayload = {
      title: "Manali Getaway",
      legs: [
        {
          listingId: stayListingId,
          quantity: 1,
          selectedRoomTypeId: roomTypeId,
          startDate: "2027-03-01T12:00:00.000Z",
          endDate: "2027-03-03T12:00:00.000Z",
        },
      ],
    };

    const [resA, resB] = await Promise.all([
      request(app)
        .post("/api/v1/itineraries")
        .set("Authorization", `Bearer ${travellerA.accessToken}`)
        .send(bookingPayload),
      request(app)
        .post("/api/v1/itineraries")
        .set("Authorization", `Bearer ${travellerB.accessToken}`)
        .send(bookingPayload),
    ]);

    const statuses = [resA.status, resB.status].sort();
    expect(statuses).toEqual([201, 409]);

    const failedRes = resA.status === 409 ? resA : resB;
    expect(failedRes.body.error.code).toBe("ROOMS_UNAVAILABLE");

    const activeLegs = await prisma.itineraryLeg.findMany({
      where: { listingId: stayListingId, status: { in: ["RESERVED", "CONFIRMED"] } },
    });
    expect(activeLegs).toHaveLength(1);
  });

  it("allows only one of two simultaneous bookings for the same cab on overlapping dates", async () => {
    const vendorToken = await registerVerifiedVendor("racecabvendor@example.com");
    const travellerA = await registerUser("racecabtravellerA@example.com");
    const travellerB = await registerUser("racecabtravellerB@example.com");

    const cabRes = await request(app)
      .post("/api/v1/listings")
      .set("Authorization", `Bearer ${vendorToken}`)
      .send({
        type: "CAB",
        title: "Manali Sedan",
        description: "Only one car available",
        city: "Manali",
        state: "Himachal Pradesh",
        vehicleType: "Sedan",
        seatingCapacity: 4,
        baseFare: 1000,
        perKmRate: 15,
      });
    const cabListingId = cabRes.body.data.listing.id as string;

    const bookingPayload = {
      title: "Manali Local Transfer",
      legs: [
        {
          listingId: cabListingId,
          quantity: 1,
          startDate: "2027-03-01T08:00:00.000Z",
          endDate: "2027-03-01T18:00:00.000Z",
        },
      ],
    };

    const [resA, resB] = await Promise.all([
      request(app)
        .post("/api/v1/itineraries")
        .set("Authorization", `Bearer ${travellerA.accessToken}`)
        .send(bookingPayload),
      request(app)
        .post("/api/v1/itineraries")
        .set("Authorization", `Bearer ${travellerB.accessToken}`)
        .send(bookingPayload),
    ]);

    const statuses = [resA.status, resB.status].sort();
    expect(statuses).toEqual([201, 409]);

    const failedRes = resA.status === 409 ? resA : resB;
    expect(failedRes.body.error.code).toBe("CAB_UNAVAILABLE");
  });

  it("allows two simultaneous bookings for the same room type on non-overlapping dates", async () => {
    const vendorToken = await registerVerifiedVendor("racenonoverlap@example.com");
    const travellerA = await registerUser("nonoverlapA@example.com");
    const travellerB = await registerUser("nonoverlapB@example.com");

    const stayRes = await request(app)
      .post("/api/v1/listings")
      .set("Authorization", `Bearer ${vendorToken}`)
      .send({
        type: "ACCOMMODATION",
        title: "Two Night Inn",
        description: "Single room, back-to-back guests",
        city: "Manali",
        state: "Himachal Pradesh",
        accommodationType: "Hotel",
        roomTypes: [{ name: "Deluxe", capacity: 2, totalRooms: 1, pricePerNight: 2000 }],
      });
    const stayListingId = stayRes.body.data.listing.id as string;
    const roomTypeId = stayRes.body.data.listing.accommodation.roomTypes[0].id as string;

    const [resA, resB] = await Promise.all([
      request(app)
        .post("/api/v1/itineraries")
        .set("Authorization", `Bearer ${travellerA.accessToken}`)
        .send({
          title: "First Stay",
          legs: [
            {
              listingId: stayListingId,
              quantity: 1,
              selectedRoomTypeId: roomTypeId,
              startDate: "2027-03-01T12:00:00.000Z",
              endDate: "2027-03-03T12:00:00.000Z",
            },
          ],
        }),
      request(app)
        .post("/api/v1/itineraries")
        .set("Authorization", `Bearer ${travellerB.accessToken}`)
        .send({
          title: "Second Stay",
          legs: [
            {
              listingId: stayListingId,
              quantity: 1,
              selectedRoomTypeId: roomTypeId,
              startDate: "2027-03-03T12:00:00.000Z",
              endDate: "2027-03-05T12:00:00.000Z",
            },
          ],
        }),
    ]);

    expect(resA.status).toBe(201);
    expect(resB.status).toBe(201);
  });
});
