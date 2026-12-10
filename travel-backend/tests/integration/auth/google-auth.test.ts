import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";
import { resetDatabase } from "../../helpers/db.helper.js";
import { mockGoogleVerifyIdToken, restoreGoogleMocks } from "../../helpers/google-mock.js";
import { createTestApp } from "../../helpers/test-app.js";

describe("POST /api/auth/google", () => {
  const app = createTestApp();

  beforeEach(async () => {
    await resetDatabase();
    restoreGoogleMocks();
    process.env.GOOGLE_CLIENT_ID = "test-google-client-id";
  });

  it("creates a verified user and returns tokens on valid Google token", async () => {
    mockGoogleVerifyIdToken({
      sub: "google-sub-123",
      email: "googleuser@example.com",
      email_verified: true,
      name: "Google Traveller",
    });

    const res = await request(app)
      .post("/api/auth/google")
      .send({ idToken: "valid-mock-google-id-token" });

    expect(res.status).toBe(200);
    expect(res.body.data.user.email).toBe("googleuser@example.com");
    expect(res.body.data.user.isVerified).toBe(true);
    expect(res.body.data.tokens.accessToken).toBeTruthy();
  });

  it("rejects invalid Google token with 401", async () => {
    mockGoogleVerifyIdToken(new Error("Token verification failed"));

    const res = await request(app)
      .post("/api/auth/google")
      .send({ idToken: "bad-mock-google-id-token" });

    expect(res.status).toBe(401);
  });
});
