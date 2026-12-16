import { afterAll, beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import { prisma } from "../../../src/shared/database/prisma.js";
import { signAccessToken } from "../../../src/modules/auth/services/token.service.js";
import { closeTestConnections, resetDatabase } from "../../helpers/db.helper.js";
import { createTestApp } from "../../helpers/test-app.js";

describe("Admin vendor application queue — region isolation", () => {
    const app = createTestApp();

    async function createAdmin(email: string, state: string) {
        const user = await prisma.user.create({
            data: { email, isAdmin: true, isVerified: true, lastActiveRole: "ADMIN" },
        });
        await prisma.adminRegion.create({
            data: { adminId: user.id, state },
        });
        const accessToken = await signAccessToken({
            userId: user.id,
            email: user.email,
            roles: ["ADMIN"],
            lastActiveRole: "ADMIN",
            onboardingComplete: true,
        });
        return accessToken;
    }

    async function createVendorApplication(email: string, state: string) {
        const vendorUser = await prisma.user.create({
            data: { email, isVerified: true },
        });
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

    it("only shows applications from the admin's assigned state in the queue", async () => {
        const upAdminToken = await createAdmin("up-admin@example.com", "Uttar Pradesh");
        const mhAdminToken = await createAdmin("mh-admin@example.com", "Maharashtra");

        await createVendorApplication("up-vendor@example.com", "Uttar Pradesh");
        const mhApplication = await createVendorApplication("mh-vendor@example.com", "Maharashtra");

        const upQueueRes = await request(app)
            .get("/api/v1/admin/vendor-applications")
            .set("Authorization", `Bearer ${upAdminToken}`);

        expect(upQueueRes.status).toBe(200);
        expect(upQueueRes.body.data.applications).toHaveLength(1);
        expect(upQueueRes.body.data.applications[0].state).toBe("Uttar Pradesh");

        const crossRegionRes = await request(app)
            .get(`/api/v1/admin/vendor-applications/${mhApplication.id}`)
            .set("Authorization", `Bearer ${upAdminToken}`);
        expect(crossRegionRes.status).toBe(404);

        const sameRegionRes = await request(app)
            .get(`/api/v1/admin/vendor-applications/${mhApplication.id}`)
            .set("Authorization", `Bearer ${mhAdminToken}`);
        expect(sameRegionRes.status).toBe(200);
    });
});