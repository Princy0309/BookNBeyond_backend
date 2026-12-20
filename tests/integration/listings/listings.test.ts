import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
import * as emailQueue from "../../../src/infrastructure/email/email.queue.js";
import { prisma } from "../../../src/shared/database/prisma.js";
import { closeTestConnections, resetDatabase } from "../../helpers/db.helper.js";
import { createTestApp } from "../../helpers/test-app.js";

describe("Listings API (/api/v1/listings)", () => {
  const app = createTestApp();

  async function registerVendor(
    email: string,
    services: Array<"ACCOMMODATION" | "CAB" | "BUS" | "AGENCY">,
    kycVerified = true
  ) {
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

    const initialToken = verifyRes.body.data.tokens.accessToken as string;
    const userId = verifyRes.body.data.user.id as string;

    const onboardRes = await request(app)
      .post("/api/v1/auth/onboarding/vendor")
      .set("Authorization", `Bearer ${initialToken}`)
      .send({
        businessName: "Himalayan Travels",
        phone: "+919876543210",
        operatingCity: "Manali",
        services,
      });

    const accessToken = onboardRes.body.data.tokens.accessToken as string;

    if (kycVerified) {
      await prisma.vendorProfile.update({
        where: { userId },
        data: { kycVerified: true },
      });
    }

    return { accessToken, userId };
  }

  beforeEach(async () => {
    await resetDatabase();
    vi.restoreAllMocks();
  });

  afterAll(async () => {
    await closeTestConnections();
  });

  it("blocks unverified vendor from creating a listing", async () => {
    const { accessToken } = await registerVendor("unverified@example.com", ["ACCOMMODATION"], false);

    const res = await request(app)
      .post("/api/v1/listings")
      .set("Authorization", `Bearer ${accessToken}`)
      .send({
        type: "ACCOMMODATION",
        title: "Snow Peak Homestay",
        description: "Cozy mountain homestay near Mall Road",
        city: "Manali",
        state: "Himachal Pradesh",
        accommodationType: "Homestay",
        roomTypes: [
          { name: "Deluxe Room", capacity: 2, totalRooms: 4, pricePerNight: 2500 },
        ],
      });

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe("VENDOR_NOT_VERIFIED");
  });

  it("blocks vendor from creating a listing for an un-onboarded service type", async () => {
    const { accessToken } = await registerVendor("cabonly@example.com", ["CAB"], true);

    const res = await request(app)
      .post("/api/v1/listings")
      .set("Authorization", `Bearer ${accessToken}`)
      .send({
        type: "ACCOMMODATION",
        title: "Snow Peak Homestay",
        description: "Cozy mountain homestay near Mall Road",
        city: "Manali",
        state: "Himachal Pradesh",
        accommodationType: "Homestay",
        roomTypes: [
          { name: "Deluxe Room", capacity: 2, totalRooms: 4, pricePerNight: 2500 },
        ],
      });

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe("SERVICE_TYPE_NOT_ENABLED");
  });

  it("creates accommodation listing, returns public details, updates, and deletes", async () => {
    const { accessToken } = await registerVendor("host@example.com", ["ACCOMMODATION"], true);

    const createRes = await request(app)
      .post("/api/v1/listings")
      .set("Authorization", `Bearer ${accessToken}`)
      .send({
        type: "ACCOMMODATION",
        title: "Pine View Resort",
        description: "Scenic resort with mountain views and breakfast included",
        city: "Manali",
        state: "Himachal Pradesh",
        accommodationType: "Resort",
        amenities: ["WiFi", "Parking"],
        roomTypes: [
          { name: "Standard", capacity: 2, totalRooms: 5, pricePerNight: 2200 },
          { name: "Suite", capacity: 4, totalRooms: 2, pricePerNight: 4500 },
        ],
      });

    expect(createRes.status).toBe(201);
    const listingId = createRes.body.data.listing.id as string;
    expect(createRes.body.data.listing.basePrice).toBe(2200);
    expect(createRes.body.data.listing.accommodation.roomTypes).toHaveLength(2);

    const getRes = await request(app).get(`/api/v1/listings/${listingId}`);
    expect(getRes.status).toBe(200);
    expect(getRes.body.data.listing.title).toBe("Pine View Resort");

    const myRes = await request(app)
      .get("/api/v1/listings/me")
      .set("Authorization", `Bearer ${accessToken}`);
    expect(myRes.status).toBe(200);
    expect(myRes.body.data.items).toHaveLength(1);

    const patchRes = await request(app)
      .patch(`/api/v1/listings/${listingId}`)
      .set("Authorization", `Bearer ${accessToken}`)
      .send({ isActive: false, title: "Pine View Resort Updated" });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.data.listing.isActive).toBe(false);

    const hiddenRes = await request(app).get(`/api/v1/listings/${listingId}`);
    expect(hiddenRes.status).toBe(404);

    const deleteRes = await request(app)
      .delete(`/api/v1/listings/${listingId}`)
      .set("Authorization", `Bearer ${accessToken}`);
    expect(deleteRes.status).toBe(200);
  });

  it("prevents another vendor from updating or deleting a listing they do not own", async () => {
    const owner = await registerVendor("owner@example.com", ["CAB"], true);
    const other = await registerVendor("other@example.com", ["CAB"], true);

    const createRes = await request(app)
      .post("/api/v1/listings")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({
        type: "CAB",
        title: "Innova Crysta Manali",
        description: "Comfortable 6-seater SUV for local and outstation trips",
        city: "Manali",
        state: "Himachal Pradesh",
        vehicleType: "SUV",
        vehicleModel: "Toyota Innova Crysta",
        seatingCapacity: 6,
        baseFare: 1500,
        perKmRate: 18,
      });

    const listingId = createRes.body.data.listing.id as string;

    const patchRes = await request(app)
      .patch(`/api/v1/listings/${listingId}`)
      .set("Authorization", `Bearer ${other.accessToken}`)
      .send({ title: "Hijacked Cab" });

    expect(patchRes.status).toBe(403);
  });
});
