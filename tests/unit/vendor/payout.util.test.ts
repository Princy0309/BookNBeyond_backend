import { describe, expect, it } from "vitest";
import {
    decryptPayoutDestination,
    encryptPayoutDestination,
    hashPayoutDestination,
    isValidBankAccount,
    isValidIfsc,
    isValidUpiId,
    maskBankAccount,
    maskUpiId,
    normalizeBankAccount,
    normalizeIfsc,
    normalizeUpiId,
} from "../../../src/modules/vendor/utils/payout.util.js";

describe("payout.util", () => {
    describe("validation and normalization", () => {
        it("validates and normalizes IFSC codes per RBI format", () => {
            expect(normalizeIfsc(" hdfc0001234 ")).toBe("HDFC0001234");
            expect(isValidIfsc("hdfc0001234")).toBe(true);
            expect(isValidIfsc("SBIN0000456")).toBe(true);
            expect(isValidIfsc("HDFC1001234")).toBe(false);
            expect(isValidIfsc("HDFC00123")).toBe(false);
        });

        it("validates bank account numbers and rejects all-zero dummy strings", () => {
            expect(normalizeBankAccount(" 987654321012 ")).toBe("987654321012");
            expect(isValidBankAccount("123456789")).toBe(true);
            expect(isValidBankAccount("987654321012345678")).toBe(true);
            expect(isValidBankAccount("12345678")).toBe(false);
            expect(isValidBankAccount("000000000")).toBe(false);
            expect(isValidBankAccount("12345abcde")).toBe(false);
        });

        it("validates and normalizes UPI IDs", () => {
            expect(normalizeUpiId(" GoaHotel.1@OKAXIS ")).toBe("goahotel.1@okaxis");
            expect(isValidUpiId("goahotel@okaxis")).toBe(true);
            expect(isValidUpiId("rohan.travels_1@ybl")).toBe(true);
            expect(isValidUpiId("invalid-upi")).toBe(false);
            expect(isValidUpiId("a@okaxis")).toBe(false);
            expect(isValidUpiId("user@123")).toBe(false);
        });
    });

    describe("masking", () => {
        it("masks bank account numbers exposing only the last 4 digits", () => {
            expect(maskBankAccount("987654321012")).toBe("********1012");
            expect(maskBankAccount("123456789")).toBe("*****6789");
        });

        it("masks UPI handles while preserving provider domain", () => {
            expect(maskUpiId("rohan.travels@okaxis")).toBe("ro***@okaxis");
            expect(maskUpiId("ab@okaxis")).toBe("a***@okaxis");
        });
    });

    describe("AES-256-GCM encryption and HMAC fingerprinting", () => {
        it("encrypts with a random IV, decrypts cleanly, and detects tampering", () => {
            const account = "987654321012";
            const first = encryptPayoutDestination(account);
            const second = encryptPayoutDestination(account);

            expect(first.startsWith("v1:")).toBe(true);
            expect(first).not.toBe(second);
            expect(first).not.toContain(account);
            expect(decryptPayoutDestination(first)).toBe(account);
            expect(decryptPayoutDestination(second)).toBe(account);

            const parts = first.split(":");
            const flipped = parts[3]?.endsWith("0") ? "1" : "0";
            const tampered = `${parts[0]}:${parts[1]}:${parts[2]}:${(parts[3] ?? "").slice(0, -1)}${flipped}`;
            expect(() => decryptPayoutDestination(tampered)).toThrow();
        });

        it("produces deterministic keyed hashes scoped by method and IFSC", () => {
            const h1 = hashPayoutDestination("BANK_ACCOUNT", "987654321012", "HDFC0001234");
            const h2 = hashPayoutDestination("BANK_ACCOUNT", "987654321012", "HDFC0001234");
            const h3 = hashPayoutDestination("BANK_ACCOUNT", "987654321012", "SBIN0000456");

            expect(h1).toHaveLength(64);
            expect(h1).toBe(h2);
            expect(h1).not.toBe(h3);
        });
    });
});