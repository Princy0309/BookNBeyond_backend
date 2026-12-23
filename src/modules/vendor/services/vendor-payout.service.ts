import { AppError } from "../../../shared/errors/app-error.js";
import * as otpService from "../../auth/services/otp.service.js";
import {
    normalizeIfsc,
    isValidIfsc,
    normalizeBankAccount,
    isValidBankAccount,
    normalizeUpiId,
    isValidUpiId,
    maskBankAccount,
    maskUpiId,
    encryptPayoutDestination,
    hashPayoutDestination,
} from "../utils/payout.util.js";
import { lookupIfscBank } from "./ifsc-lookup.service.js";
import { findVendorProfileByUserId } from "../repositories/vendor-application.repository.js";
import {
    findPayoutAccountSafe,
    findVendorIdByDestinationHash,
    upsertPayoutAccount,
} from "../repositories/vendor-payout.repository.js";
import type { setVendorPayoutSchema } from "../schemas/vendor-payout.schemas.js";
import type { z } from "zod";

type SetVendorPayoutInput = z.infer<typeof setVendorPayoutSchema>;

async function requireVerifiedVendorProfile(userId: string) {
    const vendorProfile = await findVendorProfileByUserId(userId);
    if (!vendorProfile) {
        throw AppError.badRequest(
            "Complete vendor onboarding before managing payouts",
            "VENDOR_PROFILE_REQUIRED"
        );
    }
    if (!vendorProfile.kycVerified) {
        throw AppError.forbidden(
            "Complete GST verification before setting up payouts",
            "KYC_NOT_VERIFIED"
        );
    }
    return vendorProfile;
}

export async function requestPayoutOtp(userId: string, email: string): Promise<void> {
    await requireVerifiedVendorProfile(userId);
    await otpService.issueOtp(email, "PAYOUT_OTP");
}

export async function getVendorPayoutAccount(userId: string) {
    const vendorProfile = await findVendorProfileByUserId(userId);
    if (!vendorProfile) {
        throw AppError.badRequest(
            "Complete vendor onboarding before managing payouts",
            "VENDOR_PROFILE_REQUIRED"
        );
    }
    const payoutAccount = await findPayoutAccountSafe(vendorProfile.id);
    return {
        kycVerified: vendorProfile.kycVerified,
        payoutStatus: vendorProfile.payoutStatus,
        payoutAccount,
    };
}

export async function setVendorPayout(
    userId: string,
    email: string,
    input: SetVendorPayoutInput
) {
    const vendorProfile = await requireVerifiedVendorProfile(userId);

    let ifscCode: string | null = null;
    let bankName: string | null = null;
    let accountLast4: string | null = null;
    let destinationMask: string;
    let destinationPlaintext: string;
    let destinationHash: string;

    if (input.method === "BANK_ACCOUNT") {
        const normalizedIfsc = normalizeIfsc(input.ifscCode);
        if (!isValidIfsc(normalizedIfsc)) {
            throw AppError.badRequest("Invalid IFSC code format", "INVALID_IFSC");
        }

        const normalizedAccount = normalizeBankAccount(input.accountNumber);
        if (!isValidBankAccount(normalizedAccount)) {
            throw AppError.badRequest("Invalid bank account number", "INVALID_BANK_ACCOUNT");
        }

        const lookup = await lookupIfscBank(normalizedIfsc);
        if (lookup.status === "NOT_FOUND") {
            throw AppError.badRequest(
                "IFSC code does not correspond to a real bank branch",
                "INVALID_IFSC"
            );
        }
        bankName = lookup.status === "FOUND" ? lookup.bankName : null;

        ifscCode = normalizedIfsc;
        accountLast4 = normalizedAccount.slice(-4);
        destinationMask = maskBankAccount(normalizedAccount);
        destinationPlaintext = normalizedAccount;
        destinationHash = hashPayoutDestination("BANK_ACCOUNT", normalizedAccount, normalizedIfsc);
    } else {
        const normalizedUpi = normalizeUpiId(input.upiId);
        if (!isValidUpiId(normalizedUpi)) {
            throw AppError.badRequest("Invalid UPI ID format", "INVALID_UPI_ID");
        }

        destinationMask = maskUpiId(normalizedUpi);
        destinationPlaintext = normalizedUpi;
        destinationHash = hashPayoutDestination("UPI", normalizedUpi);
    }

    const existingVendorId = await findVendorIdByDestinationHash(destinationHash);
    if (existingVendorId && existingVendorId !== vendorProfile.id) {
        throw AppError.conflict(
            "This payout destination is already registered to another vendor",
            "DUPLICATE_PAYOUT_DESTINATION"
        );
    }

    const otpStatus = await otpService.verifyOtp(email, input.otp, "PAYOUT_OTP");
    if (otpStatus === "EXPIRED") {
        throw new AppError(400, "OTP_EXPIRED", "OTP has expired. Please request a new one");
    }
    if (otpStatus === "LOCKED") {
        throw new AppError(429, "OTP_LOCKED", "Too many failed OTP attempts. Please request a new OTP");
    }
    if (otpStatus !== "VERIFIED") {
        throw new AppError(400, "INVALID_OTP", "Invalid OTP");
    }

    const destinationEncrypted = encryptPayoutDestination(destinationPlaintext);

    return upsertPayoutAccount({
        vendorId: vendorProfile.id,
        actorUserId: userId,
        method: input.method,
        accountHolderName: input.accountHolderName,
        ifscCode,
        bankName,
        accountLast4,
        destinationMask,
        destinationEncrypted,
        destinationHash,
    });
}