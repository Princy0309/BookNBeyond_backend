import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import * as emailQueue from "../../../src/infrastructure/email/email.queue.js";
import { resetDatabase } from "../../helpers/db.helper.js";
import { createTestApp } from "../../helpers/test-app.js";

describe("POST /api/auth/register & /verify-otp", () => {
  const app = createTestApp();
  let capturedOtp = "";

  beforeEach(async () => {
    await resetDatabase();
    capturedOtp = "";
    vi.restoreAllMocks();
    vi.spyOn(emailQueue, "enqueueOtpEmail").mockImplementation(async (data) => {
      capturedOtp = data.otp;
    });
  });

  it("registers a new user, verifies OTP, and returns tokens", async () => {
    const regRes = await request(app)
      .post("/api/auth/register")
      .send({
        email: "tushar@example.com",
        password: "Password123!",
        username: "tushar_1",
      });

    expect(regRes.status).toBe(201);
    expect(capturedOtp).toMatch(/^\d{6}$/);

    const verifyRes = await request(app)
      .post("/api/auth/verify-otp")
      .send({
        email: "tushar@example.com",
        otp: capturedOtp,
      });

    expect(verifyRes.status).toBe(200);
    expect(verifyRes.body.data.user.isVerified).toBe(true);
    expect(verifyRes.body.data.tokens.accessToken).toBeTruthy();
    expect(verifyRes.body.data.tokens.refreshToken).toBeTruthy();
  });

  it("allows unverified user to re-register with same email", async () => {
    await request(app)
      .post("/api/auth/register")
      .send({ email: "retry@example.com", password: "Password123!", username: "retry1" });

    const secondRes = await request(app)
      .post("/api/auth/register")
      .send({ email: "retry@example.com", password: "Password456!", username: "retry2" });

    expect(secondRes.status).toBe(201);
    expect(capturedOtp).toMatch(/^\d{6}$/);
  });

  it("rejects duplicate registration for already verified email", async () => {
    await request(app)
      .post("/api/auth/register")
      .send({ email: "verified@example.com", password: "Password123!" });

    await request(app)
      .post("/api/auth/verify-otp")
      .send({ email: "verified@example.com", otp: capturedOtp });

    const dupRes = await request(app)
      .post("/api/auth/register")
      .send({ email: "verified@example.com", password: "Password123!" });

    expect(dupRes.status).toBe(409);
  });
});
