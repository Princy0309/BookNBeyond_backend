import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
import * as emailQueue from "../../../src/infrastructure/email/email.queue.js";
import { closeTestConnections, resetDatabase } from "../../helpers/db.helper.js";
import { createTestApp } from "../../helpers/test-app.js";
import * as geocodingService from "../../../src/modules/vendor/services/geocoding.service.js";
import { s3Client } from "../../../src/shared/storage/s3.client.js";

const TINY_PNG = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
    "base64"
);

describe("POST /api/v1/vendor/applications", () => {
    const app = createTestApp();

    async function registerVendor(email: string) {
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

        const accessToken = verifyRes.body.data.tokens.accessToken as string;

        await request(app)
            .post("/api/v1/auth/onboarding/vendor")
            .set("Authorization", `Bearer ${accessToken}`)
            .send({
                businessName: "Priya's Homestay",
                phone: "+919876543210",
                operatingCity: "Noida",
                services: ["ACCOMMODATION"],
            });

        return accessToken;
    }

    beforeEach(async () => {
        await resetDatabase();
        vi.restoreAllMocks();
        vi.spyOn(s3Client, "send").mockResolvedValue({} as never);
        vi.spyOn(geocodingService, "geocodeAddressToState").mockResolvedValue({
            state: "Uttar Pradesh",
            latitude: 28.6279,
            longitude: 77.3649,
        });
    });

    afterAll(async () => {
        await closeTestConnections();
    });

    it("submits a vendor application with a real document and geocoded address", async () => {
        const accessToken = await registerVendor("vendor-app-test@example.com");

        const res = await request(app)
            .post("/api/v1/vendor/applications")
            .set("Authorization", `Bearer ${accessToken}`)
            .field("gstin", "27AAPFU0939F1ZV")
            .field("addressLine", "Sector 62")
            .field("city", "Noida")
            .attach("document", TINY_PNG, "gst-certificate.png");

        expect(res.status).toBe(201);
        expect(res.body.data.application.state).toBe("Uttar Pradesh");
        expect(res.body.data.application.gstin).toBe("27AAPFU0939F1ZV");
        expect(res.body.data.application.documentKey).toMatch(/^vendor-documents\//);
    });
});