import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
import { prisma } from "../../../src/shared/database/prisma.js";
import * as emailQueue from "../../../src/infrastructure/email/email.queue.js";
import { signAccessToken } from "../../../src/modules/auth/services/token.service.js";
import * as geocodingService from "../../../src/modules/vendor/services/geocoding.service.js";
import * as ifscLookupService from "../../../src/modules/vendor/services/ifsc-lookup.service.js";
import { s3Client } from "../../../src/shared/storage/s3.client.js";
import { closeTestConnections, resetDatabase } from "../../helpers/db.helper.js";
import { createTestApp } from "../../helpers/test-app.js";

const TINY_PNG = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
    "base64"
);

describe("Vendor payout endpoints (full HTTP lifecycle)", () => {
    const app = createTestApp();

    async function registerAndOnboardVendor(email: string) {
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
        const preOnboardToken = verifyRes.body.data.tokens.accessToken as string;

        const onboardRes = await request(app)
            .post("/api/v1/auth/onboarding/vendor")
            .set("Authorization", `Bearer ${preOnboardToken}`)
            .send({
                businessName: "Priya's Homestay",
                phone: "+919876543210",
                operatingCity: "Noida",
                services: ["ACCOMMODATION"],
            });

        return onboardRes.body.data.tokens.accessToken as string;
    }

    async function createApprovingAdmin(state: string) {
        const user = await prisma.user.create({
            data: {
                email: `admin-${Date.now()}@example.com`,
                isAdmin: true,
                isVerified: true,
                lastActiveRole: "ADMIN",
            },
        });
        await prisma.adminRegion.create({ data: { adminId: user.id, state } });
        return signAccessToken({
            userId: user.id,
            email: user.email,
            roles: ["ADMIN"],
            lastActiveRole: "ADMIN",
            onboardingComplete: true,
        });
    }

    async function makeVendorKycVerified(vendorAccessToken: string, adminAccessToken: string) {
        const applicationRes = await request(app)
            .post("/api/v1/vendor/applications")
            .set("Authorization", `Bearer ${vendorAccessToken}`)
            .field("gstin", "27AAPFU0939F1ZV")
            .field("addressLine", "Sector 62")
            .field("city", "Noida")
            .attach("document", TINY_PNG, "gst-certificate.png");

        expect(applicationRes.status).toBe(201);
        const applicationId = applicationRes.body.data.application.id as string;

        await request(app)
            .post(`/api/v1/admin/vendor-applications/${applicationId}/approve`)
            .set("Authorization", `Bearer ${adminAccessToken}`);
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
        vi.spyOn(ifscLookupService, "lookupIfscBank").mockResolvedValue({
            status: "FOUND",
            bankName: "HDFC Bank",
        });
    });

    afterAll(async () => {
        await closeTestConnections();
    });

    it("rejects unauthenticated requests", async () => {
        const res = await request(app).get("/api/v1/vendor/payout");
        expect(res.status).toBe(401);
    });

    it("blocks payout setup for a vendor who hasn't been KYC-verified yet", async () => {
        const vendorToken = await registerAndOnboardVendor("blocked-vendor@example.com");

        const res = await request(app)
            .post("/api/v1/vendor/payout/otp")
            .set("Authorization", `Bearer ${vendorToken}`);

        expect(res.status).toBe(403);
        expect(res.body.error.code).toBe("KYC_NOT_VERIFIED");
    });

    it("completes the full real-world lifecycle: apply -> admin approves -> OTP -> set payout -> masked GET", async () => {
        const vendorToken = await registerAndOnboardVendor("real-vendor@example.com");
        const adminToken = await createApprovingAdmin("Uttar Pradesh");
        await makeVendorKycVerified(vendorToken, adminToken);

        let capturedOtp = "";
        vi.spyOn(emailQueue, "enqueueOtpEmail").mockImplementation(async (data) => {
            capturedOtp = data.otp;
        });

        const otpRes = await request(app)
            .post("/api/v1/vendor/payout/otp")
            .set("Authorization", `Bearer ${vendorToken}`);
        expect(otpRes.status).toBe(200);

        const setRes = await request(app)
            .put("/api/v1/vendor/payout")
            .set("Authorization", `Bearer ${vendorToken}`)
            .send({
                method: "BANK_ACCOUNT",
                accountHolderName: "Priya Mishra",
                ifscCode: "HDFC0000001",
                accountNumber: "987654321012",
                otp: capturedOtp,
            });

        expect(setRes.status).toBe(200);
        expect(setRes.body.data.payoutAccount.bankName).toBe("HDFC Bank");
        expect(setRes.body.data.payoutAccount.destinationMask).toBe("********1012");
        expect(JSON.stringify(setRes.body)).not.toContain("destinationEncrypted");
        expect(JSON.stringify(setRes.body)).not.toContain("destinationHash");

        const getRes = await request(app)
            .get("/api/v1/vendor/payout")
            .set("Authorization", `Bearer ${vendorToken}`);

        expect(getRes.status).toBe(200);
        expect(getRes.body.data.payoutStatus).toBe("VERIFIED");
        expect(getRes.body.data.payoutAccount.destinationMask).toBe("********1012");
    });

    it("rejects an invalid OTP via the real HTTP endpoint", async () => {
        const vendorToken = await registerAndOnboardVendor("otp-fail-vendor@example.com");
        const adminToken = await createApprovingAdmin("Uttar Pradesh");
        await makeVendorKycVerified(vendorToken, adminToken);

        vi.spyOn(emailQueue, "enqueueOtpEmail").mockResolvedValue();
        await request(app)
            .post("/api/v1/vendor/payout/otp")
            .set("Authorization", `Bearer ${vendorToken}`);

        const res = await request(app)
            .put("/api/v1/vendor/payout")
            .set("Authorization", `Bearer ${vendorToken}`)
            .send({
                method: "UPI",
                accountHolderName: "Priya Mishra",
                upiId: "priya@okaxis",
                otp: "000000",
            });

        expect(res.status).toBe(400);
        expect(res.body.error.code).toBe("INVALID_OTP");
    });
});