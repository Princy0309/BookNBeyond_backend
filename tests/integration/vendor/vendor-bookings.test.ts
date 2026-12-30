import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
import * as emailQueue from "../../../src/infrastructure/email/email.queue.js";
import { prisma } from "../../../src/shared/database/prisma.js";
import { closeTestConnections, resetDatabase } from "../../helpers/db.helper.js";
import { createTestApp } from "../../helpers/test-app.js";

describe("Vendor Bookings & Room Management", () => {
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
        businessName: "Mountain Stays",
        phone: "+919876543210",
        operatingCity: "Manali",
        services: ["ACCOMMODATION"],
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

  it("lists incoming vendor bookings, enforces ownership, and completes confirmed bookings", async () => {
    const vendorToken = await registerVerifiedVendor("hotel@example.com");
    const otherVendorToken = await registerVerifiedVendor("otherhotel@example.com");
    const traveller = await registerUser("guest@example.com");

    await request(app)
      .patch("/api/v1/auth/profile")
      .set("Authorization", `Bearer ${traveller.accessToken}`)
      .send({ name: "Aryan Gupta", phone: "+919811122233" });

    const stayRes = await request(app)
      .post("/api/v1/listings")
      .set("Authorization", `Bearer ${vendorToken}`)
      .send({
        type: "ACCOMMODATION",
        title: "Snow View Villa",
        description: "Luxury mountain villa",
        city: "Manali",
        state: "Himachal Pradesh",
        accommodationType: "Homestay",
        roomTypes: [{ name: "Deluxe Room", capacity: 2, totalRooms: 4, pricePerNight: 3000 }],
      });

    const listingId = stayRes.body.data.listing.id as string;
    const roomId = stayRes.body.data.listing.accommodation.roomTypes[0].id as string;

    const itinRes = await request(app)
      .post("/api/v1/itineraries")
      .set("Authorization", `Bearer ${traveller.accessToken}`)
      .send({
        title: "Manali Stay",
        legs: [
          {
            listingId,
            quantity: 1,
            selectedRoomTypeId: roomId,
            startDate: "2027-02-10T14:00:00.000Z",
            endDate: "2027-02-12T11:00:00.000Z",
          },
        ],
      });

    const itineraryId = itinRes.body.data.itinerary.id as string;
    const legId = itinRes.body.data.itinerary.legs[0].id as string;

    const listBeforeConfirm = await request(app)
      .get("/api/v1/vendor/bookings?status=RESERVED")
      .set("Authorization", `Bearer ${vendorToken}`);

    expect(listBeforeConfirm.status).toBe(200);
    expect(listBeforeConfirm.body.data.items).toHaveLength(1);
    expect(listBeforeConfirm.body.data.items[0].itinerary.traveller.name).toBe("Aryan Gupta");

    const earlyComplete = await request(app)
      .post(`/api/v1/vendor/bookings/${legId}/complete`)
      .set("Authorization", `Bearer ${vendorToken}`);
    expect(earlyComplete.status).toBe(400);
    expect(earlyComplete.body.error.code).toBe("INVALID_BOOKING_STATUS");

    await request(app)
      .post(`/api/v1/itineraries/${itineraryId}/confirm`)
      .set("Authorization", `Bearer ${traveller.accessToken}`)
      .send({ paymentRef: "rzp_test_stay_01" });

    const forbiddenComplete = await request(app)
      .post(`/api/v1/vendor/bookings/${legId}/complete`)
      .set("Authorization", `Bearer ${otherVendorToken}`);
    expect(forbiddenComplete.status).toBe(403);

    const completeRes = await request(app)
      .post(`/api/v1/vendor/bookings/${legId}/complete`)
      .set("Authorization", `Bearer ${vendorToken}`);

    expect(completeRes.status).toBe(200);
    expect(completeRes.body.data.booking.status).toBe("COMPLETED");
    expect(completeRes.body.data.booking.escrowStatus).toBe("RELEASED");

    const updatedItin = await prisma.itinerary.findUnique({ where: { id: itineraryId } });
    expect(updatedItin?.status).toBe("COMPLETED");
  });

  it("updates room pricePerNight and totalRooms and recalculates listing basePrice", async () => {
    const vendorToken = await registerVerifiedVendor("roomowner@example.com");
    const otherToken = await registerVerifiedVendor("roomother@example.com");

    const stayRes = await request(app)
      .post("/api/v1/listings")
      .set("Authorization", `Bearer ${vendorToken}`)
      .send({
        type: "ACCOMMODATION",
        title: "Cedar Lodge",
        description: "Mountain lodge with suites",
        city: "Manali",
        state: "Himachal Pradesh",
        accommodationType: "Hotel",
        roomTypes: [
          { name: "Standard", capacity: 2, totalRooms: 5, pricePerNight: 2000 },
          { name: "Suite", capacity: 4, totalRooms: 2, pricePerNight: 4500 },
        ],
      });

    const listingId = stayRes.body.data.listing.id as string;
    const standardRoomId = stayRes.body.data.listing.accommodation.roomTypes[0].id as string;

    const forbiddenRes = await request(app)
      .patch(`/api/v1/listings/${listingId}/rooms/${standardRoomId}`)
      .set("Authorization", `Bearer ${otherToken}`)
      .send({ pricePerNight: 1800 });
    expect(forbiddenRes.status).toBe(403);

    const updateRes = await request(app)
      .patch(`/api/v1/listings/${listingId}/rooms/${standardRoomId}`)
      .set("Authorization", `Bearer ${vendorToken}`)
      .send({ pricePerNight: 2600, totalRooms: 8 });

    expect(updateRes.status).toBe(200);
    expect(updateRes.body.data.listing.basePrice).toBe(2600);
    const updatedStandard = updateRes.body.data.listing.accommodation.roomTypes.find(
      (r: { id: string }) => r.id === standardRoomId
    );
    expect(updatedStandard.pricePerNight).toBe(2600);
    expect(updatedStandard.totalRooms).toBe(8);
  });
});
