import { z } from "zod";

const bankAccountPayoutSchema = z.object({
    method: z.literal("BANK_ACCOUNT"),
    accountHolderName: z.string().trim().min(2).max(100),
    ifscCode: z.string().trim().min(1),
    accountNumber: z.string().trim().min(1),
    otp: z.string().trim().regex(/^\d{6}$/, "OTP must be 6 digits"),
});

const upiPayoutSchema = z.object({
    method: z.literal("UPI"),
    accountHolderName: z.string().trim().min(2).max(100),
    upiId: z.string().trim().min(1),
    otp: z.string().trim().regex(/^\d{6}$/, "OTP must be 6 digits"),
});

export const setVendorPayoutSchema = z.discriminatedUnion("method", [
    bankAccountPayoutSchema,
    upiPayoutSchema,
]);