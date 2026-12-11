import { describe, expect, it } from 'vitest';
import type { TokenPayload } from '../../../src/modules/auth/auth.types.js';
import {
  hashRefreshToken,
  signAccessToken,
  signRefreshToken,
  verifyAccessToken,
  verifyRefreshToken,
} from '../../../src/modules/auth/services/token.service.js';

const sampleUser: TokenPayload = {
  userId: 'user-123',
  email: 'princy@example.com',
  roles: ['TRAVELLER'],
  lastActiveRole: 'TRAVELLER',
  onboardingComplete: false,
};

describe('token service', () => {
  it('signs and verifies an Ed25519 access token with full claims', async () => {
    const token = await signAccessToken(sampleUser);
    const decoded = await verifyAccessToken(token);

    expect(decoded).toEqual(sampleUser);
  });

  it('rejects a tampered access token', async () => {
    const token = await signAccessToken(sampleUser);
    const parts = token.split('.');
    const tampered = `${parts[0]}.${parts[1]}.tamperedSignature`;

    await expect(verifyAccessToken(tampered)).rejects.toMatchObject({
      statusCode: 401,
      code: 'INVALID_ACCESS_TOKEN',
    });
  });

  it('rejects a refresh token when verified as an access token', async () => {
    const { token } = await signRefreshToken({ userId: 'user-123', sessionId: 'sess-1' });

    await expect(verifyAccessToken(token)).rejects.toMatchObject({
      statusCode: 401,
      code: 'INVALID_ACCESS_TOKEN',
    });
  });

  it('signs and verifies an Ed25519 refresh token with userId, sessionId, and tokenId', async () => {
    const { token, tokenId } = await signRefreshToken({
      userId: 'user-123',
      sessionId: 'sess-1',
    });

    const decoded = await verifyRefreshToken(token);
    expect(decoded).toEqual({
      userId: 'user-123',
      sessionId: 'sess-1',
      tokenId,
    });
  });

  it('rejects an access token when verified as a refresh token', async () => {
    const accessToken = await signAccessToken(sampleUser);

    await expect(verifyRefreshToken(accessToken)).rejects.toMatchObject({
      statusCode: 401,
      code: 'INVALID_REFRESH_TOKEN',
    });
  });

  it('hashes refresh tokens deterministically without exposing plaintext', () => {
    const raw = 'sample.refresh.token';
    const hash1 = hashRefreshToken(raw);
    const hash2 = hashRefreshToken(raw);
    const differentHash = hashRefreshToken('another.refresh.token');

    expect(hash1).toBe(hash2);
    expect(hash1).not.toBe(raw);
    expect(hash1).not.toBe(differentHash);
    expect(hash1).toMatch(/^[0-9a-f]{64}$/);
  });
});