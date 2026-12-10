import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { redis } from "../../../shared/redis/client.js";
import { enqueueOtpEmail } from "../../../infrastructure/email/email.queue.js";
import { EmailJobType } from "../../../infrastructure/email/email.types.js";
import { generateOtp, hashToken, timingSafeEqualHex } from "../../../shared/security/crypto.js";

export type OtpVerificationStatus = "VERIFIED" | "INVALID" | "EXPIRED" | "LOCKED";

interface OtpRecord {
  otpHash: string;
  attempts: number;
  expiresAt: number;
}

const OTP_TTL_SECONDS = 10 * 60;
const OTP_MAX_ATTEMPTS = 5;
const memoryStore = new Map<string, OtpRecord>();

let cachedLuaScript: string | null = null;

function getLuaScript(): string {
  if (cachedLuaScript) {
    return cachedLuaScript;
  }
  const currentDir = path.dirname(fileURLToPath(import.meta.url));
  const scriptPath = path.resolve(currentDir, "../../../shared/redis/scripts/otp-verify.lua");
  cachedLuaScript = fs.readFileSync(scriptPath, "utf8");
  return cachedLuaScript;
}

function buildOtpKey(email: string, purpose: EmailJobType): string {
  return `otp:${purpose.toLowerCase()}:${email.trim().toLowerCase()}`;
}

export async function issueOtp(email: string, purpose: EmailJobType): Promise<string> {
  const normalizedEmail = email.trim().toLowerCase();
  const otp = generateOtp(6);
  const otpHash = hashToken(otp);
  const key = buildOtpKey(normalizedEmail, purpose);

  if (redis) {
    const payload = JSON.stringify({ otpHash, attempts: 0 });
    await redis.set(key, payload, "EX", OTP_TTL_SECONDS);
  } else {
    memoryStore.set(key, {
      otpHash,
      attempts: 0,
      expiresAt: Date.now() + OTP_TTL_SECONDS * 1000,
    });
  }

  await enqueueOtpEmail({
    to: normalizedEmail,
    otp,
    purpose,
    expiresInMinutes: OTP_TTL_SECONDS / 60,
  });

  return otp;
}

export async function verifyOtp(
  email: string,
  otp: string,
  purpose: EmailJobType
): Promise<OtpVerificationStatus> {
  const key = buildOtpKey(email, purpose);
  const expectedHash = hashToken(otp.trim());

  if (redis) {
    const result = await redis.eval(
      getLuaScript(),
      1,
      key,
      expectedHash,
      String(OTP_MAX_ATTEMPTS)
    );
    const code = Number(result);
    if (code === 1) return "VERIFIED";
    if (code === -1) return "EXPIRED";
    if (code === -2) return "LOCKED";
    return "INVALID";
  }

  const record = memoryStore.get(key);
  if (!record || record.expiresAt <= Date.now()) {
    memoryStore.delete(key);
    return "EXPIRED";
  }

  if (record.attempts >= OTP_MAX_ATTEMPTS) {
    memoryStore.delete(key);
    return "LOCKED";
  }

  if (timingSafeEqualHex(record.otpHash, expectedHash)) {
    memoryStore.delete(key);
    return "VERIFIED";
  }

  record.attempts += 1;
  if (record.attempts >= OTP_MAX_ATTEMPTS) {
    memoryStore.delete(key);
    return "LOCKED";
  }

  memoryStore.set(key, record);
  return "INVALID";
}

export async function clearOtp(email: string, purpose: EmailJobType): Promise<void> {
  const key = buildOtpKey(email, purpose);
  if (redis) {
    await redis.del(key);
  } else {
    memoryStore.delete(key);
  }
}
