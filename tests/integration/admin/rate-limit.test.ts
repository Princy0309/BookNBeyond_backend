import { afterAll, beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import { prisma } from "../../../src/shared/database/prisma.js";
import { signAccessToken } from "../../../src/modules/auth/services/token.service.js";
import { closeTestConnections, resetDatabase } from "../../helpers/db.helper.js";
import { createTestApp } from "../../helpers/test-app.js";

describe("Admin endpoint rate limiting", () => {
    const app = createTestApp();

    async function createAdmin(email: string, state: string) {
        const user = await prisma.user.create({
            data: { email, isAdmin: true, isVerified: true, lastActiveRole: "ADMIN" },
        });
        await prisma.adminRegion.create({
            data: { adminId: user.id, state },
        });
        return signAccessToken({
            userId: user.id,
            email: user.email,
            roles: ["ADMIN"],
            lastActiveRole: "ADMIN",
            onboardingComplete: true,
        });
    }

    async function createVendorApplication(email: string, state: string) {
        const vendorUser = await prisma.user.create({ data: { email, isVerified: true } });
        const vendorProfile = await prisma.vendorProfile.create({
            data: {
                userId: vendorUser.id,
                businessName: "Test Vendor",
                phone: "+919876543210",
                operatingCity: "TestCity",
                services: ["ACCOMMODATION"],
            },
        });
        return prisma.vendorApplication.create({
            data: {
                vendorId: vendorProfile.id,
                gstin: "27AAPFU0939F1ZV",
                documentKey: "vendor-documents/test.png",
                documentMime: "image/png",
                documentSizeBytes: 100,
                addressLine: "Test Address",
                city: "TestCity",
                state,
            },
        });
    }

    beforeEach(async () => {
        await resetDatabase();
    });

    afterAll(async () => {
        await closeTestConnections();
    });

    it("blocks the 21st approve request within a minute with 429", async () => {
        const accessToken = await createAdmin("rl-admin@example.com", "Uttar Pradesh");
        const application = await createVendorApplication("rl-vendor@example.com", "Uttar Pradesh");

        const statuses: number[] = [];
        for (let i = 0; i < 21; i++) {
            const res = await request(app)
                .post(`/api/v1/admin/vendor-applications/${application.id}/approve`)
                .set("Authorization", `Bearer ${accessToken}`);
            statuses.push(res.status);
        }

        expect(statuses.slice(0, 20)).not.toContain(429);
        expect(statuses[20]).toBe(429);
    });
});