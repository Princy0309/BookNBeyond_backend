import { randomUUID } from "node:crypto";
import { env } from "../../../config/env.js";
import { parseDurationMs } from "../../../config/security.js";
import { AppError } from "../../../shared/errors/app-error.js";
import { redis } from "../../../shared/redis/client.js";
import type { AuthUserResponse, TokenPair } from "../auth.types.js";
import {
  createSession,
  findSessionById,
  listActiveUserSessions,
  revokeAllUserSessions as revokeAllUserSessionsRepo,
  revokeSessionById,
  rotateSessionTokenHash,
} from "../repositories/session.repository.js";
import { findById, toAuthUserResponse } from "../repositories/user.repository.js";
import {
  hashRefreshToken,
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
} from "./token.service.js";

export interface SessionMeta {
  deviceInfo?: string;
  ipAddress?: string;
}

const REFRESH_TOKEN_TTL_MS = parseDurationMs(env.JWT_REFRESH_EXPIRES_IN);

// How long a just-rotated-away refresh token hash is still accepted, so that
// near-simultaneous duplicate refresh calls (e.g. two browser tabs) from the
// same legitimate client get served the same new tokens instead of being
// mistaken for an attacker replaying a stolen token.
const REFRESH_GRACE_TTL_SECONDS = 10;
const GRACE_LOOKUP_RETRIES = 3;
const GRACE_LOOKUP_DELAY_MS = 20;

export function buildRefreshGraceKey(oldHash: string): string {
  return `auth:refresh-grace:${oldHash}`;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function findGraceTokenPair(oldHash: string): Promise<TokenPair | null> {
  for (let attempt = 0; attempt < GRACE_LOOKUP_RETRIES; attempt++) {
    const cached = await redis.get(buildRefreshGraceKey(oldHash));
    if (cached) {
      return JSON.parse(cached) as TokenPair;
    }
    if (attempt < GRACE_LOOKUP_RETRIES - 1) {
      await sleep(GRACE_LOOKUP_DELAY_MS);
    }
  }
  return null;
}

function refreshExpiryDate(): Date {
  return new Date(Date.now() + REFRESH_TOKEN_TTL_MS);
}

function buildAccessTokenPayload(user: AuthUserResponse) {
  return {
    userId: user.id,
    email: user.email,
    roles: user.roles,
    lastActiveRole: user.lastActiveRole,
    onboardingComplete: user.onboardingComplete,
  };
}

export async function createSessionAndTokens(
  user: AuthUserResponse,
  meta: SessionMeta = {}
): Promise<TokenPair> {
  const sessionId = randomUUID();

  const accessToken = await signAccessToken(buildAccessTokenPayload(user));
  const { token: refreshToken } = await signRefreshToken({
    userId: user.id,
    sessionId,
  });

  await createSession({
    id: sessionId,
    userId: user.id,
    refreshTokenHash: hashRefreshToken(refreshToken),
    deviceInfo: meta.deviceInfo,
    ipAddress: meta.ipAddress,
    expiresAt: refreshExpiryDate(),
  });

  return { accessToken, refreshToken };
}

export async function refreshSession(
  refreshToken: string,
  meta: SessionMeta = {}
): Promise<TokenPair> {
  const payload = await verifyRefreshToken(refreshToken);
  const presentedHash = hashRefreshToken(refreshToken);

  const session = await findSessionById(payload.sessionId);

  if (!session || session.userId !== payload.userId) {
    throw new AppError(401, "INVALID_REFRESH_TOKEN", "Invalid refresh token");
  }

  if (session.revokedAt || session.expiresAt.getTime() <= Date.now()) {
    throw new AppError(401, "REFRESH_TOKEN_EXPIRED", "Refresh token has expired");
  }

  if (session.refreshTokenHash !== presentedHash) {
    const graced = await findGraceTokenPair(presentedHash);
    if (graced) {
      return graced;
    }

    await revokeSessionById(session.id);
    throw new AppError(401, "REFRESH_TOKEN_REUSED", "Refresh token has already been used");
  }

  const user = await findById(payload.userId);
  if (!user) {
    throw new AppError(401, "INVALID_REFRESH_TOKEN", "Invalid refresh token");
  }

  const authUser = toAuthUserResponse(user);
  const accessToken = await signAccessToken(buildAccessTokenPayload(authUser));
  const { token: newRefreshToken } = await signRefreshToken({
    userId: payload.userId,
    sessionId: payload.sessionId,
  });

  const rotated = await rotateSessionTokenHash({
    sessionId: session.id,
    expectedOldHash: presentedHash,
    newHash: hashRefreshToken(newRefreshToken),
    newExpiresAt: refreshExpiryDate(),
    deviceInfo: meta.deviceInfo,
    ipAddress: meta.ipAddress,
  });

  if (!rotated) {
    // Lost a race: another request rotated this exact token first. If that
    // winner already cached its result, this is a benign duplicate request,
    // not theft - hand back the same tokens instead of failing.
    const graced = await findGraceTokenPair(presentedHash);
    if (graced) {
      return graced;
    }
    throw new AppError(401, "REFRESH_TOKEN_REUSED", "Refresh token has already been used");
  }

  const newTokenPair: TokenPair = { accessToken, refreshToken: newRefreshToken };
  await redis.set(
    buildRefreshGraceKey(presentedHash),
    JSON.stringify(newTokenPair),
    "EX",
    REFRESH_GRACE_TTL_SECONDS
  );

  return newTokenPair;
}

export async function logout(refreshToken: string): Promise<void> {
  const payload = await verifyRefreshToken(refreshToken).catch(() => null);
  if (!payload) {
    return;
  }

  await revokeSessionById(payload.sessionId, payload.userId);
}

export async function revokeAllUserSessions(userId: string): Promise<void> {
  await revokeAllUserSessionsRepo(userId);
}

export async function listSessions(userId: string) {
  return listActiveUserSessions(userId);
}

export async function revokeSession(userId: string, sessionId: string): Promise<void> {
  const revoked = await revokeSessionById(sessionId, userId);
  if (!revoked) {
    throw new AppError(404, "SESSION_NOT_FOUND", "Session not found");
  }
}