import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import * as emailQueue from '../../../src/infrastructure/email/email.queue.js';
import { buildRefreshGraceKey } from '../../../src/modules/auth/services/session.service.js';
import { hashRefreshToken } from '../../../src/modules/auth/services/token.service.js';
import { prisma } from '../../../src/shared/database/prisma.js';
import { redis } from '../../../src/shared/redis/client.js';
import { closeTestConnections, resetDatabase } from '../../helpers/db.helper.js';
import { createTestApp } from '../../helpers/test-app.js';

describe('POST /api/v1/auth/refresh (rotation & reuse detection)', () => {
  const app = createTestApp();
  let initialRefreshToken = '';
  let userId = '';

  beforeEach(async () => {
    await resetDatabase();
    vi.restoreAllMocks();

    let capturedOtp = '';
    vi.spyOn(emailQueue, 'enqueueOtpEmail').mockImplementation(async (data) => {
      capturedOtp = data.otp;
    });

    await request(app).post('/api/v1/auth/register').send({
      email: 'rotate@example.com',
      password: 'Password123!',
    });

    const verifyRes = await request(app).post('/api/v1/auth/verify-otp').send({
      email: 'rotate@example.com',
      otp: capturedOtp,
    });

    initialRefreshToken = verifyRes.body.data.tokens.refreshToken;
    userId = verifyRes.body.data.user.id;
  });

  afterAll(async () => {
    await closeTestConnections();
  });

  it('rotates refresh tokens on valid refresh and updates the session hash in Postgres', async () => {
    const res = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: initialRefreshToken });

    expect(res.status).toBe(200);
    expect(res.body.data.tokens.accessToken).toBeTruthy();
    expect(res.body.data.tokens.refreshToken).toBeTruthy();
    expect(res.body.data.tokens.refreshToken).not.toBe(initialRefreshToken);

    const session = await prisma.session.findFirst({ where: { userId } });
    expect(session?.refreshTokenHash).toBe(hashRefreshToken(res.body.data.tokens.refreshToken));
    expect(session?.revokedAt).toBeNull();
  });

  it('serves the same tokens on an immediate replay (grace window) without revoking', async () => {
    const firstRefresh = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: initialRefreshToken });
    expect(firstRefresh.status).toBe(200);
    const newestRefreshToken = firstRefresh.body.data.tokens.refreshToken;

    const immediateReplay = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: initialRefreshToken });
    expect(immediateReplay.status).toBe(200);
    expect(immediateReplay.body.data.tokens.refreshToken).toBe(newestRefreshToken);

    const followUp = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: newestRefreshToken });
    expect(followUp.status).toBe(200);
  });

  it('revokes the whole session when a used refresh token is replayed after the grace window', async () => {
    const firstRefresh = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: initialRefreshToken });
    expect(firstRefresh.status).toBe(200);

    const newestRefreshToken = firstRefresh.body.data.tokens.refreshToken;

    // Simulate the grace window having already expired.
    await redis.del(buildRefreshGraceKey(hashRefreshToken(initialRefreshToken)));

    const replay = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: initialRefreshToken });
    expect(replay.status).toBe(401);
    expect(replay.body.error.code).toBe('REFRESH_TOKEN_REUSED');

    const legitimateNext = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: newestRefreshToken });
    expect(legitimateNext.status).toBe(401);
  });

  it('rejects empty or malformed refresh tokens', async () => {
    const emptyRes = await request(app).post('/api/v1/auth/refresh').send({ refreshToken: '' });
    expect(emptyRes.status).toBe(400);

    const badJwtRes = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: 'not-a-valid-jwt' });
    expect(badJwtRes.status).toBe(400);
  });
});