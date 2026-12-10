import { AppError } from "../../../shared/errors/app-error.js";
import { redis } from "../../../shared/redis/client.js";
import { generateSecureToken, hashPassword, hashToken } from "../../../shared/security/crypto.js";
import { AuthSessionResponse } from "../auth.types.js";
import {
  findByEmail,
  findById,
  toAuthUserResponse,
  updateUserPassword,
} from "../repositories/user.repository.js";
import { RequestMeta } from "./auth.service.js";
import * as otpService from "./otp.service.js";
import { createSessionAndTokens, revokeAllUserSessions } from "./session.service.js";

const RESET_TOKEN_TTL_SECONDS = 10 * 60;
const memoryResetTokens = new Map<string, { userId: string; expiresAt: number }>();

function buildResetTokenKey(tokenHash: string): string {
  return `pwd-reset:${tokenHash}`;
}

export async function requestPasswordReset(emailInput: string): Promise<void> {
  const email = emailInput.trim().toLowerCase();
  const user = await findByEmail(email);

  if (!user || !user.isVerified) {
    return;
  }

  await otpService.issueOtp(email, "RESET_PASSWORD_OTP");
}

export async function verifyResetOtp(
  emailInput: string,
  otp: string
): Promise<{ resetToken: string }> {
  const email = emailInput.trim().toLowerCase();
  const user = await findByEmail(email);

  if (!user) {
    throw new AppError(400, "INVALID_OTP", "Invalid OTP");
  }

  const status = await otpService.verifyOtp(email, otp, "RESET_PASSWORD_OTP");

  if (status === "EXPIRED") {
    throw new AppError(400, "OTP_EXPIRED", "OTP has expired. Please request a new one");
  }
  if (status === "LOCKED") {
    throw new AppError(429, "OTP_LOCKED", "Too many failed OTP attempts. Please request a new OTP");
  }
  if (status !== "VERIFIED") {
    throw new AppError(400, "INVALID_OTP", "Invalid OTP");
  }

  const resetToken = generateSecureToken(32);
  const tokenHash = hashToken(resetToken);
  const key = buildResetTokenKey(tokenHash);

  if (redis) {
    await redis.set(key, user.id, "EX", RESET_TOKEN_TTL_SECONDS);
  } else {
    memoryResetTokens.set(key, {
      userId: user.id,
      expiresAt: Date.now() + RESET_TOKEN_TTL_SECONDS * 1000,
    });
  }

  return { resetToken };
}

export async function resetPassword(
  resetToken: string,
  newPassword: string,
  meta: RequestMeta = {}
): Promise<AuthSessionResponse> {
  const tokenHash = hashToken(resetToken.trim());
  const key = buildResetTokenKey(tokenHash);
  let userId: string | null = null;

  if (redis) {
    userId = await redis.get(key);
    if (userId) {
      await redis.del(key);
    }
  } else {
    const entry = memoryResetTokens.get(key);
    if (entry && entry.expiresAt > Date.now()) {
      userId = entry.userId;
    }
    memoryResetTokens.delete(key);
  }

  if (!userId) {
    throw new AppError(400, "INVALID_RESET_TOKEN", "Reset token is invalid or expired");
  }

  const existingUser = await findById(userId);
  if (!existingUser) {
    throw new AppError(404, "USER_NOT_FOUND", "User not found");
  }

  const passwordHash = await hashPassword(newPassword);
  const updatedUser = await updateUserPassword(userId, passwordHash);

  await revokeAllUserSessions(userId);

  const authUser = toAuthUserResponse(updatedUser);
  const tokens = await createSessionAndTokens(authUser, meta);

  return { user: authUser, tokens };
}
