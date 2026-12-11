import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import * as emailQueue from '../../../src/infrastructure/email/email.queue.js';
import { closeTestConnections, resetDatabase } from '../../helpers/db.helper.js';
import { createTestApp } from '../../helpers/test-app.js';

describe('Concurrent refresh protection', () => {
  const app = createTestApp();
  let refreshToken = '';

  beforeEach(async () => {
    await resetDatabase();
    vi.restoreAllMocks();

    let capturedOtp = '';
    vi.spyOn(emailQueue, 'enqueueOtpEmail').mockImplementation(async (data) => {
      capturedOtp = data.otp;
    });

    await request(app).post('/api/v1/auth/register').send({
      email: 'race@example.com',
      password: 'Password123!',
    });

    const verifyRes = await request(app).post('/api/v1/auth/verify-otp').send({
      email: 'race@example.com',
      otp: capturedOtp,
    });

    refreshToken = verifyRes.body.data.tokens.refreshToken;
  });

  afterAll(async () => {
    await closeTestConnections();
  });

  it('serves every simultaneous refresh call the same new tokens instead of treating them as reuse', async () => {
    const responses = await Promise.all(
      Array.from({ length: 5 }, () =>
        request(app).post('/api/v1/auth/refresh').send({ refreshToken })
      )
    );

    expect(responses.every((r) => r.status === 200)).toBe(true);

    const issuedRefreshTokens = new Set(
      responses.map((r) => r.body.data.tokens.refreshToken as string)
    );
    expect(issuedRefreshTokens.size).toBe(1);

    const [winningRefreshToken] = [...issuedRefreshTokens];
    const nextRefresh = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: winningRefreshToken });
    expect(nextRefresh.status).toBe(200);
  });
});