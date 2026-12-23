import crypto from "node:crypto";
import { env } from "../../../config/env.js";

const IFSC_REGEX = /^[A-Z]{4}0[A-Z0-9]{6}$/;
const BANK_ACCOUNT_REGEX = /^\d{9,18}$/;
const UPI_ID_REGEX = /^[a-z0-9._-]{2,64}@[a-z]{2,32}$/;

const PAYOUT_KEY_SALT = "booknbeyond-payout-salt-v1";
const PAYOUT_KEY_INFO = "booknbeyond-payout-aes256gcm-v1";

export function normalizeIfsc(ifsc: string): string {
    return ifsc.trim().toUpperCase();
}

export function isValidIfsc(ifsc: string): boolean {
    return IFSC_REGEX.test(normalizeIfsc(ifsc));
}

export function normalizeBankAccount(accountNumber: string): string {
    return accountNumber.trim();
}

export function isValidBankAccount(accountNumber: string): boolean {
    const normalized = normalizeBankAccount(accountNumber);
    return BANK_ACCOUNT_REGEX.test(normalized) && !/^0+$/.test(normalized);
}

export function normalizeUpiId(upiId: string): string {
    return upiId.trim().toLowerCase();
}

export function isValidUpiId(upiId: string): boolean {
    return UPI_ID_REGEX.test(normalizeUpiId(upiId));
}

export function maskBankAccount(accountNumber: string): string {
    const normalized = normalizeBankAccount(accountNumber);
    const last4 = normalized.slice(-4);
    return `${"*".repeat(Math.max(4, normalized.length - 4))}${last4}`;
}

export function maskUpiId(upiId: string): string {
    const normalized = normalizeUpiId(upiId);
    const atIndex = normalized.indexOf("@");
    if (atIndex <= 0) {
        return "***";
    }
    const handle = normalized.slice(0, atIndex);
    const provider = normalized.slice(atIndex);
    const visiblePrefix = handle.length <= 2 ? handle.slice(0, 1) : handle.slice(0, 2);
    return `${visiblePrefix}***${provider}`;
}

function getPayoutKey(): Buffer {
    if (env.PAYOUT_ENCRYPTION_KEY) {
        return Buffer.from(env.PAYOUT_ENCRYPTION_KEY, "hex");
    }
    return Buffer.from(
        crypto.hkdfSync(
            "sha256",
            Buffer.from(env.TOKEN_PEPPER, "hex"),
            PAYOUT_KEY_SALT,
            PAYOUT_KEY_INFO,
            32
        )
    );
}

export function encryptPayoutDestination(plaintext: string): string {
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv("aes-256-gcm", getPayoutKey(), iv);
    const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
    const authTag = cipher.getAuthTag();
    return `v1:${iv.toString("hex")}:${authTag.toString("hex")}:${encrypted.toString("hex")}`;
}

export function decryptPayoutDestination(payload: string): string {
    const parts = payload.split(":");
    if (parts.length !== 4 || parts[0] !== "v1") {
        throw new Error("Invalid encrypted payout payload format");
    }
    const [, ivHex, tagHex, dataHex] = parts;
    if (ivHex === undefined || tagHex === undefined || dataHex === undefined) {
        throw new Error("Incomplete encrypted payout payload");
    }
    const decipher = crypto.createDecipheriv(
        "aes-256-gcm",
        getPayoutKey(),
        Buffer.from(ivHex, "hex")
    );
    decipher.setAuthTag(Buffer.from(tagHex, "hex"));
    const decrypted = Buffer.concat([
        decipher.update(Buffer.from(dataHex, "hex")),
        decipher.final(),
    ]);
    return decrypted.toString("utf8");
}

export function hashPayoutDestination(
    method: "BANK_ACCOUNT" | "UPI",
    normalizedDestination: string,
    ifscCode = ""
): string {
    return crypto
        .createHmac("sha256", getPayoutKey())
        .update(`${method}:${normalizedDestination}:${ifscCode}`)
        .digest("hex");
}