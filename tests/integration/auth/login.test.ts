import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import * as emailQueue from "../../../src/infrastructure/email/email.queue.js";
import { resetDatabase } from "../../helpers/db.helper.js";
import { createTestApp } from "../../helpers/test-app.js";

describe("POST /api/auth/login", () => {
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
      .send({
        email: "login@example.com",
        password: "Password123!",
        username: "login_user",
      });

    await request(app)
      .post("/api/auth/verify-otp")
      .send({ email: "login@example.com", otp: capturedOtp });
  });

  it("logs in with email and returns user + tokens", async () => {
    const res = await request(app)
      .post("/api/auth/login")
      .send({ identifier: "login@example.com", password: "Password123!" });

    expect(res.status).toBe(200);
    expect(res.body.data.user.email).toBe("login@example.com");
    expect(res.body.data.tokens.accessToken).toBeTruthy();
  });

  it("logs in with username", async () => {
    const res = await request(app)
      .post("/api/auth/login")
      .send({ identifier: "login_user", password: "Password123!" });

    expect(res.status).toBe(200);
    expect(res.body.data.user.username).toBe("login_user");
  });

  it("logs in with email field as alias for identifier", async () => {
    const res = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: "login@example.com", password: "Password123!" });

    expect(res.status).toBe(200);
    expect(res.body.data.user.email).toBe("login@example.com");
  });

  it("rejects wrong password with 401", async () => {
    const res = await request(app)
      .post("/api/auth/login")
      .send({ identifier: "login@example.com", password: "WrongPassword1" });

    expect(res.status).toBe(401);
  });
});
