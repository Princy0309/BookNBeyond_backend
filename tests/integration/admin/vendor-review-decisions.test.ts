import { afterAll, beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import { prisma } from "../../../src/shared/database/prisma.js";
import { signAccessToken } from "../../../src/modules/auth/services/token.service.js";
import { closeTestConnections, resetDatabase } from "../../helpers/db.helper.js";
import { createTestApp } from "../../helpers/test-app.js";

describe("Admin vendor application approve/reject", () => {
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
        return { id: user.id, accessToken };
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

    it("approves an application and writes an audit log entry", async () => {
        const admin = await createAdmin("up-admin@example.com", "Uttar Pradesh");
        const application = await createVendorApplication("up-vendor@example.com", "Uttar Pradesh");

        const res = await request(app)
            .post(`/api/v1/admin/vendor-applications/${application.id}/approve`)
            .set("Authorization", `Bearer ${admin.accessToken}`);

        expect(res.status).toBe(200);
        expect(res.body.data.application.status).toBe("VERIFIED");
        expect(res.body.data.application.reviewedById).toBe(admin.id);

        const vendorProfile = await prisma.vendorProfile.findUniqueOrThrow({
            where: { id: application.vendorId },
        });
        expect(vendorProfile.kycVerified).toBe(true);

        const auditLogs = await prisma.auditLog.findMany({ where: { targetId: application.id } });
        expect(auditLogs).toHaveLength(1);
        expect(auditLogs[0]!.action).toBe("VENDOR_APPLICATION_APPROVED");
        expect(auditLogs[0]!.actorId).toBe(admin.id);
    });

    it("rejects an application with a reason and writes an audit log entry", async () => {
        const admin = await createAdmin("up-admin@example.com", "Uttar Pradesh");
        const application = await createVendorApplication("up-vendor@example.com", "Uttar Pradesh");

        const missingReasonRes = await request(app)
            .post(`/api/v1/admin/vendor-applications/${application.id}/reject`)
            .set("Authorization", `Bearer ${admin.accessToken}`)
            .send({});
        expect(missingReasonRes.status).toBe(400);

        const res = await request(app)
            .post(`/api/v1/admin/vendor-applications/${application.id}/reject`)
            .set("Authorization", `Bearer ${admin.accessToken}`)
            .send({ rejectionReason: "GST certificate photo is blurry and unreadable" });

        expect(res.status).toBe(200);
        expect(res.body.data.application.status).toBe("REJECTED");
        expect(res.body.data.application.rejectionReason).toBe(
            "GST certificate photo is blurry and unreadable"
        );

        const auditLogs = await prisma.auditLog.findMany({ where: { targetId: application.id } });
        expect(auditLogs).toHaveLength(1);
        expect(auditLogs[0]!.action).toBe("VENDOR_APPLICATION_REJECTED");
    });

    it("blocks re-reviewing an already-decided application", async () => {
        const admin = await createAdmin("up-admin@example.com", "Uttar Pradesh");
        const application = await createVendorApplication("up-vendor@example.com", "Uttar Pradesh");

        await request(app)
            .post(`/api/v1/admin/vendor-applications/${application.id}/approve`)
            .set("Authorization", `Bearer ${admin.accessToken}`);

        const secondAttempt = await request(app)
            .post(`/api/v1/admin/vendor-applications/${application.id}/approve`)
            .set("Authorization", `Bearer ${admin.accessToken}`);

        expect(secondAttempt.status).toBe(409);
    });

    it("blocks an admin from reviewing an application outside their region", async () => {
        const upAdmin = await createAdmin("up-admin@example.com", "Uttar Pradesh");
        const mhApplication = await createVendorApplication("mh-vendor@example.com", "Maharashtra");

        const res = await request(app)
            .post(`/api/v1/admin/vendor-applications/${mhApplication.id}/approve`)
            .set("Authorization", `Bearer ${upAdmin.accessToken}`);

        expect(res.status).toBe(404);
    });
});