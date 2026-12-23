import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { prisma } from "../../../src/shared/database/prisma.js";
import * as emailQueue from "../../../src/infrastructure/email/email.queue.js";
import {
    requestPayoutOtp,
    getVendorPayoutAccount,
    setVendorPayout,
} from "../../../src/modules/vendor/services/vendor-payout.service.js";
import { closeTestConnections, resetDatabase } from "../../helpers/db.helper.js";

async function createVendor(email: string, kycVerified: boolean) {
    const user = await prisma.user.create({ data: { email, isVerified: true } });
    const vendorProfile = await prisma.vendorProfile.create({
        data: {
            userId: user.id,
            businessName: "Test Vendor",
            phone: "+919876543210",
            operatingCity: "TestCity",
            services: ["ACCOMMODATION"],
            kycVerified,
        },
    });
    return { userId: user.id, email: user.email, vendorId: vendorProfile.id };
}

async function requestOtpAndCapture(userId: string, email: string): Promise<string> {
    let capturedOtp = "";
    vi.spyOn(emailQueue, "enqueueOtpEmail").mockImplementation(async (data) => {
        capturedOtp = data.otp;
    });
    await requestPayoutOtp(userId, email);
    return capturedOtp;
}

describe("vendor payout service", () => {
    beforeEach(async () => {
        await resetDatabase();
        vi.restoreAllMocks();
    });

    afterAll(async () => {
        await closeTestConnections();
    });

    it("blocks payout setup when KYC is not verified", async () => {
        const vendor = await createVendor("unverified@example.com", false);

        await expect(
            setVendorPayout(vendor.userId, vendor.email, {
                method: "UPI",
                accountHolderName: "Test Vendor",
                upiId: "test@okaxis",
                otp: "123456",
            })
        ).rejects.toMatchObject({ statusCode: 403, code: "KYC_NOT_VERIFIED" });
    });

    it("sets up a bank account payout, fetching the real bank name via IFSC lookup", async () => {
        const vendor = await createVendor("bank-vendor@example.com", true);
        const otp = await requestOtpAndCapture(vendor.userId, vendor.email);

        const result = await setVendorPayout(vendor.userId, vendor.email, {
            method: "BANK_ACCOUNT",
            accountHolderName: "Test Vendor",
            ifscCode: "HDFC0000001",
            accountNumber: "987654321012",
            otp,
        });

        expect(result.method).toBe("BANK_ACCOUNT");
        expect(result.bankName).toBe("HDFC Bank");
        expect(result.accountLast4).toBe("1012");
        expect(result.destinationMask).toBe("********1012");
        expect(Object.keys(result)).not.toContain("destinationEncrypted");
        expect(Object.keys(result)).not.toContain("destinationHash");

        const profile = await prisma.vendorProfile.findUniqueOrThrow({
            where: { id: vendor.vendorId },
        });
        expect(profile.payoutStatus).toBe("VERIFIED");
    });

    it("switching from bank to UPI clears the stale bank fields", async () => {
        const vendor = await createVendor("switch-vendor@example.com", true);

        const otp1 = await requestOtpAndCapture(vendor.userId, vendor.email);
        await setVendorPayout(vendor.userId, vendor.email, {
            method: "BANK_ACCOUNT",
            accountHolderName: "Test Vendor",
            ifscCode: "HDFC0000001",
            accountNumber: "987654321012",
            otp: otp1,
        });

        const otp2 = await requestOtpAndCapture(vendor.userId, vendor.email);
        const result = await setVendorPayout(vendor.userId, vendor.email, {
            method: "UPI",
            accountHolderName: "Test Vendor",
            upiId: "testvendor@okaxis",
            otp: otp2,
        });

        expect(result.method).toBe("UPI");
        expect(result.ifscCode).toBeNull();
        expect(result.bankName).toBeNull();
        expect(result.accountLast4).toBeNull();
    });

    it("rejects a duplicate payout destination already used by another vendor", async () => {
        const vendorA = await createVendor("vendor-a@example.com", true);
        const otpA = await requestOtpAndCapture(vendorA.userId, vendorA.email);
        await setVendorPayout(vendorA.userId, vendorA.email, {
            method: "UPI",
            accountHolderName: "Vendor A",
            upiId: "shared@okaxis",
            otp: otpA,
        });

        const vendorB = await createVendor("vendor-b@example.com", true);
        const otpB = await requestOtpAndCapture(vendorB.userId, vendorB.email);

        await expect(
            setVendorPayout(vendorB.userId, vendorB.email, {
                method: "UPI",
                accountHolderName: "Vendor B",
                upiId: "shared@okaxis",
                otp: otpB,
            })
        ).rejects.toMatchObject({ statusCode: 409, code: "DUPLICATE_PAYOUT_DESTINATION" });
    });

    it("rejects an invalid OTP", async () => {
        const vendor = await createVendor("otp-vendor@example.com", true);
        await requestOtpAndCapture(vendor.userId, vendor.email);

        await expect(
            setVendorPayout(vendor.userId, vendor.email, {
                method: "UPI",
                accountHolderName: "Test Vendor",
                upiId: "test@okaxis",
                otp: "000000",
            })
        ).rejects.toMatchObject({ statusCode: 400, code: "INVALID_OTP" });
    });

    it("reports KYC and payout status alongside the account on GET", async () => {
        const vendor = await createVendor("status-vendor@example.com", true);
        const before = await getVendorPayoutAccount(vendor.userId);
        expect(before.kycVerified).toBe(true);
        expect(before.payoutStatus).toBe("ON_HOLD");
        expect(before.payoutAccount).toBeNull();
    });
});