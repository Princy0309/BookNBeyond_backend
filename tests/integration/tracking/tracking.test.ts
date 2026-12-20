import { createServer, type Server as HttpServer } from "node:http";
import { io as createSocketClient, type Socket } from "socket.io-client";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
import * as emailQueue from "../../../src/infrastructure/email/email.queue.js";
import { prisma } from "../../../src/shared/database/prisma.js";
import { closeSocketServer, initSocketServer } from "../../../src/shared/socket/io.js";
import { closeTestConnections, resetDatabase } from "../../helpers/db.helper.js";
import { createTestApp } from "../../helpers/test-app.js";

describe("Tracking API & Socket.IO (/api/v1/tracking)", () => {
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
        businessName: "Mountain Wheels",
        phone: "+919876543210",
        operatingCity: "Manali",
        services: ["BUS", "CAB", "ACCOMMODATION"],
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

  it("creates cab tracking with default stages and rejects unsupported listing types", async () => {
    const vendorToken = await registerVerifiedVendor("vendor@example.com");

    const cabRes = await request(app)
      .post("/api/v1/listings")
      .set("Authorization", `Bearer ${vendorToken}`)
      .send({
        type: "CAB",
        title: "Dzire Manali",
        description: "Comfortable 4-seater cab",
        city: "Manali",
        state: "Himachal Pradesh",
        vehicleType: "Sedan",
        seatingCapacity: 4,
        baseFare: 1200,
        perKmRate: 15,
      });
    const cabId = cabRes.body.data.listing.id as string;

    const stayRes = await request(app)
      .post("/api/v1/listings")
      .set("Authorization", `Bearer ${vendorToken}`)
      .send({
        type: "ACCOMMODATION",
        title: "Pine Cottage",
        description: "Cozy mountain cottage",
        city: "Manali",
        state: "Himachal Pradesh",
        accommodationType: "Homestay",
        roomTypes: [{ name: "Room", capacity: 2, totalRooms: 2, pricePerNight: 2000 }],
      });
    const stayId = stayRes.body.data.listing.id as string;

    const trackCabRes = await request(app)
      .post("/api/v1/tracking")
      .set("Authorization", `Bearer ${vendorToken}`)
      .send({ listingId: cabId, etaMinutes: 25 });

    expect(trackCabRes.status).toBe(201);
    expect(trackCabRes.body.data.tracking.mode).toBe("CAB");
    expect(trackCabRes.body.data.tracking.checkpoints).toHaveLength(5);
    expect(trackCabRes.body.data.tracking.checkpoints[0].stage).toBe("DRIVER_ASSIGNED");

    const trackStayRes = await request(app)
      .post("/api/v1/tracking")
      .set("Authorization", `Bearer ${vendorToken}`)
      .send({ listingId: stayId });

    expect(trackStayRes.status).toBe(400);
    expect(trackStayRes.body.error.code).toBe("UNSUPPORTED_TRACKING_TYPE");
  });

  it("streams live location, milestones, and completion events over Socket.IO", async () => {
    const vendorToken = await registerVerifiedVendor("busvendor@example.com");
    const traveller = await registerUser("traveller@example.com");

    const busRes = await request(app)
      .post("/api/v1/listings")
      .set("Authorization", `Bearer ${vendorToken}`)
      .send({
        type: "BUS",
        title: "Volvo Delhi-Manali",
        description: "Overnight AC sleeper bus",
        city: "Delhi",
        state: "Delhi",
        operatorName: "Beyond Bus",
        busType: "AC Sleeper",
        sourceCity: "Delhi",
        destinationCity: "Manali",
        departureTime: "2027-01-15T20:00:00.000Z",
        arrivalTime: "2027-01-16T08:00:00.000Z",
        seats: [{ seatNumber: "L1", seatClass: "SLEEPER", price: 1400 }],
      });
    const busId = busRes.body.data.listing.id as string;

    const createTrackRes = await request(app)
      .post("/api/v1/tracking")
      .set("Authorization", `Bearer ${vendorToken}`)
      .send({
        listingId: busId,
        etaMinutes: 720,
        checkpoints: [
          { name: "ISBT Kashmere Gate, Delhi", stage: "BOARDING", latitude: 28.6675, longitude: 77.2282 },
          { name: "Chandigarh Stop", stage: "STOP", latitude: 30.7333, longitude: 76.7794 },
          { name: "Manali Bus Stand", stage: "DROP", latitude: 32.2432, longitude: 77.1892 },
        ],
      });

    expect(createTrackRes.status).toBe(201);
    const trackingId = createTrackRes.body.data.tracking.id as string;

    httpServer = createServer(app);
    initSocketServer(httpServer);
    await new Promise<void>((resolve) => httpServer!.listen(0, "127.0.0.1", resolve));
    const address = httpServer.address();
    if (!address || typeof address === "string") {
      throw new Error("Expected numeric server port");
    }
    const baseUrl = `http://127.0.0.1:${address.port}`;

    const unauthSocket: Socket = createSocketClient(baseUrl, {
      transports: ["websocket"],
      reconnection: false,
    });
    const unauthErr = await new Promise<Error>((resolve) => {
      unauthSocket.on("connect_error", resolve);
    });
    expect(unauthErr.message).toBe("UNAUTHORIZED");
    unauthSocket.disconnect();

    const clientSocket: Socket = createSocketClient(baseUrl, {
      transports: ["websocket"],
      reconnection: false,
      auth: { token: traveller.accessToken },
    });
    await new Promise<void>((resolve, reject) => {
      clientSocket.on("connect", () => resolve());
      clientSocket.on("connect_error", reject);
    });

    clientSocket.emit("tracking:join", { trackingId });
    await new Promise((r) => setTimeout(r, 50));

    const locationEventPromise = new Promise<Record<string, unknown>>((resolve) => {
      clientSocket.once("tracking:location", resolve);
    });

    const locRes = await request(app)
      .patch(`/api/v1/tracking/${trackingId}/location`)
      .set("Authorization", `Bearer ${vendorToken}`)
      .send({ latitude: 29.15, longitude: 77.02, etaMinutes: 640 });
    expect(locRes.status).toBe(200);

    const locationEvent = await locationEventPromise;
    expect(locationEvent.trackingId).toBe(trackingId);
    expect(locationEvent.latitude).toBe(29.15);
    expect(locationEvent.longitude).toBe(77.02);
    expect(locationEvent.etaMinutes).toBe(640);

    const milestonePromise = new Promise<Record<string, unknown>>((resolve) => {
      clientSocket.once("tracking:milestone", resolve);
    });

    const adv1 = await request(app)
      .post(`/api/v1/tracking/${trackingId}/advance`)
      .set("Authorization", `Bearer ${vendorToken}`)
      .send({ etaMinutes: 600 });
    expect(adv1.status).toBe(200);
    expect(adv1.body.data.tracking.status).toBe("IN_PROGRESS");

    const milestone1 = await milestonePromise;
    expect(milestone1.status).toBe("IN_PROGRESS");

    await request(app)
      .post(`/api/v1/tracking/${trackingId}/advance`)
      .set("Authorization", `Bearer ${vendorToken}`)
      .send({ etaMinutes: 240 });

    const completedPromise = new Promise<Record<string, unknown>>((resolve) => {
      clientSocket.once("tracking:completed", resolve);
    });

    const advFinal = await request(app)
      .post(`/api/v1/tracking/${trackingId}/advance`)
      .set("Authorization", `Bearer ${vendorToken}`)
      .send({});
    expect(advFinal.status).toBe(200);
    expect(advFinal.body.data.tracking.status).toBe("COMPLETED");
    expect(advFinal.body.data.tracking.escrowReleaseReady).toBe(true);

    const completedEvent = await completedPromise;
    expect(completedEvent.escrowReleaseReady).toBe(true);

    const getRes = await request(app)
      .get(`/api/v1/tracking/${trackingId}`)
      .set("Authorization", `Bearer ${traveller.accessToken}`);
    expect(getRes.status).toBe(200);
    expect(getRes.body.data.tracking.status).toBe("COMPLETED");

    clientSocket.disconnect();
  });
});
