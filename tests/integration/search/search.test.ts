import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
import * as emailQueue from "../../../src/infrastructure/email/email.queue.js";
import { prisma } from "../../../src/shared/database/prisma.js";
import { closeTestConnections, resetDatabase } from "../../helpers/db.helper.js";
import { createTestApp } from "../../helpers/test-app.js";

describe("GET /api/v1/search", () => {
  const app = createTestApp();

  async function seedVerifiedVendor() {
    let capturedOtp = "";
    vi.spyOn(emailQueue, "enqueueOtpEmail").mockImplementation(async (data) => {
      capturedOtp = data.otp;
    });

    await request(app).post("/api/v1/auth/register").send({
      email: "vendor@example.com",
      password: "Password123!",
    });

    const verifyRes = await request(app).post("/api/v1/auth/verify-otp").send({
      email: "vendor@example.com",
      otp: capturedOtp,
    });

    const initialToken = verifyRes.body.data.tokens.accessToken as string;
    const userId = verifyRes.body.data.user.id as string;

    const onboardRes = await request(app)
      .post("/api/v1/auth/onboarding/vendor")
      .set("Authorization", `Bearer ${initialToken}`)
      .send({
        businessName: "Beyond Travels",
        phone: "+919876543210",
        operatingCity: "Manali",
        services: ["ACCOMMODATION", "BUS", "CAB", "AGENCY"],
      });

    const accessToken = onboardRes.body.data.tokens.accessToken as string;

    await prisma.vendorProfile.update({
      where: { userId },
      data: { kycVerified: true },
    });

    return accessToken;
  }

  beforeEach(async () => {
    await resetDatabase();
    vi.restoreAllMocks();
  });

  afterAll(async () => {
    await closeTestConnections();
  });

  it("returns grouped results for type=ALL and filters by type, route, guests, and price", async () => {
    const token = await seedVerifiedVendor();

    await request(app)
      .post("/api/v1/listings")
      .set("Authorization", `Bearer ${token}`)
      .send({
        type: "ACCOMMODATION",
        title: "Riverfront Cottage",
        description: "Quiet riverside stay in Old Manali",
        city: "Manali",
        state: "Himachal Pradesh",
        accommodationType: "Homestay",
        roomTypes: [
          { name: "Family Suite", capacity: 4, totalRooms: 3, pricePerNight: 3200 },
        ],
      });

    await request(app)
      .post("/api/v1/listings")
      .set("Authorization", `Bearer ${token}`)
      .send({
        type: "ACCOMMODATION",
        title: "Budget Hostel",
        description: "Shared dorms for solo backpackers",
        city: "Manali",
        state: "Himachal Pradesh",
        accommodationType: "Hostel",
        roomTypes: [
          { name: "Dorm Bed", capacity: 1, totalRooms: 10, pricePerNight: 600 },
        ],
      });

    await request(app)
      .post("/api/v1/listings")
      .set("Authorization", `Bearer ${token}`)
      .send({
        type: "BUS",
        title: "Volvo AC Sleeper Delhi to Manali",
        description: "Overnight luxury Volvo bus with charging ports",
        city: "Delhi",
        state: "Delhi",
        operatorName: "Beyond Bus",
        busType: "AC Sleeper",
        sourceCity: "Delhi",
        destinationCity: "Manali",
        departureTime: "2027-01-15T20:00:00.000Z",
        arrivalTime: "2027-01-16T08:00:00.000Z",
        seats: [
          { seatNumber: "L1", seatClass: "SLEEPER", price: 1400 },
          { seatNumber: "L2", seatClass: "SLEEPER", price: 1400 },
        ],
      });

    await request(app)
      .post("/api/v1/listings")
      .set("Authorization", `Bearer ${token}`)
      .send({
        type: "CAB",
        title: "Manali Dzire Sedan",
        description: "Clean sedan for airport pickup and sightseeing",
        city: "Manali",
        state: "Himachal Pradesh",
        vehicleType: "Sedan",
        seatingCapacity: 4,
        baseFare: 1200,
        perKmRate: 14,
      });

    await request(app)
      .post("/api/v1/listings")
      .set("Authorization", `Bearer ${token}`)
      .send({
        type: "PACKAGE",
        title: "Manali Winter Escape 4D3N",
        description: "Complete 4-day tour from Delhi to Manali with stay and transfers",
        city: "Manali",
        state: "Himachal Pradesh",
        sourceCity: "Delhi",
        destinationCity: "Manali",
        durationDays: 4,
        startDate: "2027-01-15T00:00:00.000Z",
        endDate: "2027-01-18T00:00:00.000Z",
        maxGroupSize: 12,
        pricePerPerson: 8500,
        inclusions: ["Stay", "Breakfast", "Volvo Transfer"],
        itinerary: [
          { day: 1, title: "Arrival", description: "Check-in and local walk" },
        ],
      });

    const groupedRes = await request(app).get("/api/v1/search?destination=Manali");
    expect(groupedRes.status).toBe(200);
    expect(groupedRes.body.data.mode).toBe("GROUPED");
    expect(groupedRes.body.data.results.accommodations).toHaveLength(2);
    expect(groupedRes.body.data.results.buses).toHaveLength(1);
    expect(groupedRes.body.data.results.cabs).toHaveLength(1);
    expect(groupedRes.body.data.results.packages).toHaveLength(1);

    const stayRes = await request(app).get(
      "/api/v1/search?type=ACCOMMODATION&destination=Manali&guests=3&minPrice=1000&maxPrice=5000&sortBy=price_asc"
    );
    expect(stayRes.status).toBe(200);
    expect(stayRes.body.data.mode).toBe("PAGINATED");
    expect(stayRes.body.data.items).toHaveLength(1);
    expect(stayRes.body.data.items[0].title).toBe("Riverfront Cottage");

    const busRes = await request(app).get(
      "/api/v1/search?type=BUS&source=Delhi&destination=Manali&date=2027-01-15&guests=2"
    );
    expect(busRes.status).toBe(200);
    expect(busRes.body.data.items).toHaveLength(1);
    expect(busRes.body.data.items[0].bus.availableSeats).toBe(2);

    const cachedBusRes = await request(app).get(
      "/api/v1/search?type=BUS&source=Delhi&destination=Manali&date=2027-01-15&guests=2"
    );
    expect(cachedBusRes.status).toBe(200);
    expect(cachedBusRes.body.data.items).toHaveLength(1);
  });

  it("rejects invalid price range where minPrice > maxPrice", async () => {
    const res = await request(app).get("/api/v1/search?minPrice=5000&maxPrice=1000");
    expect(res.status).toBe(400);
  });
});
