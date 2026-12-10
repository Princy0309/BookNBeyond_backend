import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import * as emailQueue from "../../../src/infrastructure/email/email.queue.js";
import { resetDatabase } from "../../helpers/db.helper.js";
import { createTestApp } from "../../helpers/test-app.js";

describe("Password Reset Flow", () => {
  const app = createTestApp();
  let capturedOtp = "";

  beforeEach(async () => {
    await resetDatabase();
    capturedOtp = "";
    vi.restoreAllMocks();
    vi.spyOn(emailQueue, "enqueueOtpEmail").mockImplementation(async (data) => {
      capturedOtp = data.otp;
    });

    await request(app)
      .post("/api/auth/register")
      .send({ email: "pwd@example.com", password: "OldPassword1!" });

    await request(app)
      .post("/api/auth/verify-otp")
      .send({ email: "pwd@example.com", otp: capturedOtp });
  });

  it("resets password via OTP and allows login with new password", async () => {
    const forgotRes = await request(app)
      .post("/api/auth/forgot-password")
      .send({ email: "pwd@example.com" });

    expect(forgotRes.status).toBe(200);
    expect(capturedOtp).toMatch(/^\d{6}$/);

    const verifyRes = await request(app)
      .post("/api/auth/verify-reset-otp")
      .send({ email: "pwd@example.com", otp: capturedOtp });

    expect(verifyRes.status).toBe(200);
    const resetToken = verifyRes.body.data.resetToken;
    expect(resetToken).toBeTruthy();

    const resetRes = await request(app)
      .post("/api/auth/reset-password")
      .send({ resetToken, newPassword: "NewPassword1!" });

    expect(resetRes.status).toBe(200);
    expect(resetRes.body.data.tokens.accessToken).toBeTruthy();

    const oldLoginRes = await request(app)
      .post("/api/auth/login")
      .send({ identifier: "pwd@example.com", password: "OldPassword1!" });
    expect(oldLoginRes.status).toBe(401);

    const newLoginRes = await request(app)
      .post("/api/auth/login")
      .send({ identifier: "pwd@example.com", password: "NewPassword1!" });
    expect(newLoginRes.status).toBe(200);
  });
});
