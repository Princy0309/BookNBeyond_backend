import { SignJWT, jwtVerify, importPKCS8, importSPKI, errors as joseErrors, type CryptoKey } from 'jose';
import crypto, { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { env } from '../../../config/env.js';
import { AppError } from '../../../shared/errors/app-error.js';
import type { TokenPayload, RefreshTokenPayload } from '../auth.types.js';

const ALG = 'EdDSA';
const ACCESS_TOKEN_TTL = env.JWT_ACCESS_EXPIRES_IN;
const REFRESH_TOKEN_TTL = env.JWT_REFRESH_EXPIRES_IN;
const ISSUER = 'travel-backend';
const AUDIENCE = 'travel-app';

function keyId(publicKeyBase64: string): string {
  return crypto.createHash('sha256').update(publicKeyBase64).digest('hex').slice(0, 8);
}

const ACCESS_KID = keyId(env.JWT_ACCESS_PUBLIC_KEY);
const REFRESH_KID = keyId(env.JWT_REFRESH_PUBLIC_KEY);

function decodePem(base64Pem: string): string {
  return Buffer.from(base64Pem, 'base64').toString('utf8');
}

let accessPrivateKeyPromise: Promise<CryptoKey> | null = null;
let accessPublicKeyPromise: Promise<CryptoKey> | null = null;
let refreshPrivateKeyPromise: Promise<CryptoKey> | null = null;
let refreshPublicKeyPromise: Promise<CryptoKey> | null = null;

function getAccessPrivateKey(): Promise<CryptoKey> {
  if (!accessPrivateKeyPromise) {
    accessPrivateKeyPromise = importPKCS8(decodePem(env.JWT_ACCESS_PRIVATE_KEY), ALG);
  }
  return accessPrivateKeyPromise;
}

function getAccessPublicKey(): Promise<CryptoKey> {
  if (!accessPublicKeyPromise) {
    accessPublicKeyPromise = importSPKI(decodePem(env.JWT_ACCESS_PUBLIC_KEY), ALG);
  }
  return accessPublicKeyPromise;
}

function getRefreshPrivateKey(): Promise<CryptoKey> {
  if (!refreshPrivateKeyPromise) {
    refreshPrivateKeyPromise = importPKCS8(decodePem(env.JWT_REFRESH_PRIVATE_KEY), ALG);
  }
  return refreshPrivateKeyPromise;
}

function getRefreshPublicKey(): Promise<CryptoKey> {
  if (!refreshPublicKeyPromise) {
    refreshPublicKeyPromise = importSPKI(decodePem(env.JWT_REFRESH_PUBLIC_KEY), ALG);
  }
  return refreshPublicKeyPromise;
}

const roleEnum = z.enum(['TRAVELLER', 'VENDOR', 'ADMIN']);

const accessClaimsSchema = z.object({
  email: z.string(),
  roles: z.array(roleEnum),
  lastActiveRole: roleEnum,
  onboardingComplete: z.boolean(),
});

const refreshClaimsSchema = z.object({
  sessionId: z.string(),
});

export async function signAccessToken(payload: TokenPayload): Promise<string> {
  const privateKey = await getAccessPrivateKey();
  const { userId, email, roles, lastActiveRole, onboardingComplete } = payload;

  return new SignJWT({ email, roles, lastActiveRole, onboardingComplete })
    .setProtectedHeader({ alg: ALG, kid: ACCESS_KID })
    .setSubject(userId)
    .setIssuer(ISSUER)
    .setAudience(AUDIENCE)
    .setIssuedAt()
    .setExpirationTime(ACCESS_TOKEN_TTL)
    .sign(privateKey);
}

export async function verifyAccessToken(token: string): Promise<TokenPayload> {
  const publicKey = await getAccessPublicKey();

  let payload;
  try {
    const result = await jwtVerify(token, publicKey, {
      algorithms: [ALG],
      issuer: ISSUER,
      audience: AUDIENCE,
    });
    payload = result.payload;
  } catch (err) {
    if (err instanceof joseErrors.JWTExpired) {
      throw new AppError(401, 'ACCESS_TOKEN_EXPIRED', 'Access token has expired');
    }
    throw new AppError(401, 'INVALID_ACCESS_TOKEN', 'Invalid access token');
  }

  if (!payload.sub) {
    throw new AppError(401, 'INVALID_ACCESS_TOKEN', 'Invalid access token');
  }

  const claims = accessClaimsSchema.safeParse(payload);
  if (!claims.success) {
    throw new AppError(401, 'INVALID_ACCESS_TOKEN', 'Invalid access token');
  }

  return { userId: payload.sub, ...claims.data };
}

export async function signRefreshToken(
  payload: Omit<RefreshTokenPayload, 'tokenId'>
): Promise<{ token: string; tokenId: string }> {
  const privateKey = await getRefreshPrivateKey();
  const tokenId = randomUUID();

  const token = await new SignJWT({ sessionId: payload.sessionId })
    .setProtectedHeader({ alg: ALG, kid: REFRESH_KID })
    .setSubject(payload.userId)
    .setIssuer(ISSUER)
    .setAudience(AUDIENCE)
    .setJti(tokenId)
    .setIssuedAt()
    .setExpirationTime(REFRESH_TOKEN_TTL)
    .sign(privateKey);

  return { token, tokenId };
}

export async function verifyRefreshToken(token: string): Promise<RefreshTokenPayload> {
  const publicKey = await getRefreshPublicKey();

  let payload;
  try {
    const result = await jwtVerify(token, publicKey, {
      algorithms: [ALG],
      issuer: ISSUER,
      audience: AUDIENCE,
    });
    payload = result.payload;
  } catch (err) {
    if (err instanceof joseErrors.JWTExpired) {
      throw new AppError(401, 'REFRESH_TOKEN_EXPIRED', 'Refresh token has expired');
    }
    throw new AppError(401, 'INVALID_REFRESH_TOKEN', 'Invalid refresh token');
  }

  if (!payload.sub || !payload.jti) {
    throw new AppError(401, 'INVALID_REFRESH_TOKEN', 'Invalid refresh token');
  }

  const claims = refreshClaimsSchema.safeParse(payload);
  if (!claims.success) {
    throw new AppError(401, 'INVALID_REFRESH_TOKEN', 'Invalid refresh token');
  }

  return { userId: payload.sub, sessionId: claims.data.sessionId, tokenId: payload.jti };
}

export function hashRefreshToken(token: string): string {
  return crypto.createHmac('sha256', env.TOKEN_PEPPER).update(token).digest('hex');
}