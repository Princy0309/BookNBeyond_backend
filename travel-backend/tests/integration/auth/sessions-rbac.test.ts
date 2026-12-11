import express from 'express';
import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import * as emailQueue from '../../../src/infrastructure/email/email.queue.js';
import { authenticate, authorize } from '../../../src/modules/auth/index.js';
import { signAccessToken } from '../../../src/modules/auth/services/token.service.js';
import { prisma } from '../../../src/shared/database/prisma.js';
import { errorMiddleware } from '../../../src/shared/middleware/error.middleware.js';
import { requestIdMiddleware } from '../../../src/shared/middleware/request-id.middleware.js';
import { closeTestConnections, resetDatabase } from '../../helpers/db.helper.js';
import { createTestApp } from '../../helpers/test-app.js';

describe('Sessions & RBAC integration', () => {
  const app = createTestApp();

  async function registerAndVerify(email: string) {
    let capturedOtp = '';
    vi.spyOn(emailQueue, 'enqueueOtpEmail').mockImplementation(async (data) => {
      capturedOtp = data.otp;
    });

    await request(app).post('/api/v1/auth/register').send({
      email,
      password: 'Password123!',
    });

    const verifyRes = await request(app).post('/api/v1/auth/verify-otp').send({
      email,
      otp: capturedOtp,
    });

    return {
      user: verifyRes.body.data.user as { id: string; email: string },
      tokens: verifyRes.body.data.tokens as { accessToken: string; refreshToken: string },
    };
  }

  beforeEach(async () => {
    await resetDatabase();
    vi.restoreAllMocks();
  });

  afterAll(async () => {
    await closeTestConnections();
  });

  it('lists active sessions without exposing refreshTokenHash and allows revoking own session only', async () => {
    const userA = await registerAndVerify('usera@example.com');
    const userB = await registerAndVerify('userb@example.com');

    const listRes = await request(app)
      .get('/api/v1/auth/sessions')
      .set('Authorization', `Bearer ${userA.tokens.accessToken}`);

    expect(listRes.status).toBe(200);
    expect(listRes.body.data.sessions).toHaveLength(1);
    const sessionA = listRes.body.data.sessions[0];
    expect(sessionA.id).toBeTruthy();
    expect(sessionA.refreshTokenHash).toBeUndefined();

    const idorAttempt = await request(app)
      .delete(`/api/v1/auth/sessions/${sessionA.id}`)
      .set('Authorization', `Bearer ${userB.tokens.accessToken}`);
    expect(idorAttempt.status).toBe(404);

    const revokeOwn = await request(app)
      .delete(`/api/v1/auth/sessions/${sessionA.id}`)
      .set('Authorization', `Bearer ${userA.tokens.accessToken}`);
    expect(revokeOwn.status).toBe(200);

    const refreshAfterRevoke = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: userA.tokens.refreshToken });
    expect(refreshAfterRevoke.status).toBe(401);
  });

  it('logs out single session cleanly and logout-all revokes every device session', async () => {
    const firstLogin = await registerAndVerify('multi@example.com');

    const secondLogin = await request(app).post('/api/v1/auth/login').send({
      identifier: 'multi@example.com',
      password: 'Password123!',
    });
    expect(secondLogin.status).toBe(200);

    const logoutAllRes = await request(app)
      .post('/api/v1/auth/logout-all')
      .set('Authorization', `Bearer ${firstLogin.tokens.accessToken}`);
    expect(logoutAllRes.status).toBe(200);

    const refresh1 = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: firstLogin.tokens.refreshToken });
    const refresh2 = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: secondLogin.body.data.tokens.refreshToken });

    expect(refresh1.status).toBe(401);
    expect(refresh2.status).toBe(401);
  });

  it('logout revokes the targeted session and saves valid lastActiveRole', async () => {
    const session = await registerAndVerify('logout@example.com');

    const logoutRes = await request(app).post('/api/v1/auth/logout').send({
      refreshToken: session.tokens.refreshToken,
      lastActiveRole: 'TRAVELLER',
    });
    expect(logoutRes.status).toBe(200);

    const dbUser = await prisma.user.findUnique({ where: { id: session.user.id } });
    expect(dbUser?.lastActiveRole).toBe('TRAVELLER');

    const refreshAfterLogout = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: session.tokens.refreshToken });
    expect(refreshAfterLogout.status).toBe(401);
  });

  it('enforces authenticate and authorize RBAC middleware', async () => {
    const rbacApp = express();
    rbacApp.use(requestIdMiddleware);
    rbacApp.get('/vendor-only', authenticate, authorize('VENDOR'), (req, res) => {
      res.status(200).json({ userId: req.user?.userId });
    });
    rbacApp.get('/traveller-or-vendor', authenticate, authorize('TRAVELLER', 'VENDOR'), (_req, res) => {
      res.status(200).json({ ok: true });
    });
    rbacApp.use(errorMiddleware);

    const unauth = await request(rbacApp).get('/vendor-only');
    expect(unauth.status).toBe(401);

    const travellerToken = await signAccessToken({
      userId: 'u-1',
      email: 't@example.com',
      roles: ['TRAVELLER'],
      lastActiveRole: 'TRAVELLER',
      onboardingComplete: true,
    });

    const forbidden = await request(rbacApp)
      .get('/vendor-only')
      .set('Authorization', `Bearer ${travellerToken}`);
    expect(forbidden.status).toBe(403);

    const allowed = await request(rbacApp)
      .get('/traveller-or-vendor')
      .set('Authorization', `Bearer ${travellerToken}`);
    expect(allowed.status).toBe(200);
  });
});