import { createServer, type Server as HttpServer } from "node:http";
import { io as createSocketClient, type Socket } from "socket.io-client";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
import * as emailQueue from "../../../src/infrastructure/email/email.queue.js";
import { prisma } from "../../../src/shared/database/prisma.js";
import { closeSocketServer, initSocketServer } from "../../../src/shared/socket/io.js";
import { closeTestConnections, resetDatabase } from "../../helpers/db.helper.js";
import { createTestApp } from "../../helpers/test-app.js";

describe("Itinerary booking broadcasts live availability over Socket.IO", () => {
  const app = createTestApp();
  let httpServer: HttpServer | null = null;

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
    await closeSocketServer();
    if (httpServer) {
      await new Promise<void>((resolve) => httpServer!.close(() => resolve()));
      httpServer = null;
    }
    await closeTestConnections();
  });

  it("notifies everyone watching a listing when a booking changes its availability", async () => {
    const vendorToken = await registerVerifiedVendor("socketvendor@example.com");
    const traveller = await registerUser("sockettraveller@example.com");
    const watcher = await registerUser("socketwatcher@example.com");

    const stayRes = await request(app)
      .post("/api/v1/listings")
      .set("Authorization", `Bearer ${vendorToken}`)
      .send({
        type: "ACCOMMODATION",
        title: "Live Update Inn",
        description: "Two rooms, watched live",
        city: "Manali",
        state: "Himachal Pradesh",
        accommodationType: "Hotel",
        roomTypes: [{ name: "Deluxe", capacity: 2, totalRooms: 2, pricePerNight: 2000 }],
      });
    const stayListingId = stayRes.body.data.listing.id as string;
    const roomTypeId = stayRes.body.data.listing.accommodation.roomTypes[0].id as string;

    httpServer = createServer(app);
    initSocketServer(httpServer);
    await new Promise<void>((resolve) => httpServer!.listen(0, "127.0.0.1", resolve));
    const address = httpServer.address();
    if (!address || typeof address === "string") {
      throw new Error("Expected numeric server port");
    }
    const baseUrl = `http://127.0.0.1:${address.port}`;

    const watcherSocket: Socket = createSocketClient(baseUrl, {
      transports: ["websocket"],
      reconnection: false,
      auth: { token: watcher.accessToken },
    });
    await new Promise<void>((resolve, reject) => {
      watcherSocket.on("connect", () => resolve());
      watcherSocket.on("connect_error", reject);
    });

    watcherSocket.emit("listing:join", { listingId: stayListingId });
    await new Promise((r) => setTimeout(r, 50));

    const bookedEventPromise = new Promise<Record<string, unknown>>((resolve) => {
      watcherSocket.once("listing:availability", resolve);
    });

    const bookRes = await request(app)
      .post("/api/v1/itineraries")
      .set("Authorization", `Bearer ${traveller.accessToken}`)
      .send({
        title: "Manali Weekend",
        legs: [
          {
            listingId: stayListingId,
            quantity: 1,
            selectedRoomTypeId: roomTypeId,
            startDate: "2027-04-01T12:00:00.000Z",
            endDate: "2027-04-03T12:00:00.000Z",
          },
        ],
      });
    expect(bookRes.status).toBe(201);
    const itineraryId = bookRes.body.data.itinerary.id as string;
    const legId = bookRes.body.data.itinerary.legs[0].id as string;

    const bookedEvent = await bookedEventPromise;
    expect(bookedEvent.listingId).toBe(stayListingId);
    expect((bookedEvent.roomTypes as Array<{ availableRooms: number }>)[0]?.availableRooms).toBe(1);

    const cancelledEventPromise = new Promise<Record<string, unknown>>((resolve) => {
      watcherSocket.once("listing:availability", resolve);
    });

    const cancelRes = await request(app)
      .post(`/api/v1/itineraries/${itineraryId}/legs/${legId}/cancel`)
      .set("Authorization", `Bearer ${traveller.accessToken}`);
    expect(cancelRes.status).toBe(200);

    const cancelledEvent = await cancelledEventPromise;
    expect((cancelledEvent.roomTypes as Array<{ availableRooms: number }>)[0]?.availableRooms).toBe(2);

    watcherSocket.disconnect();
  });
});
