import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import * as emailQueue from "../../../src/infrastructure/email/email.queue.js";
import { resetDatabase } from "../../helpers/db.helper.js";
import { createTestApp } from "../../helpers/test-app.js";

describe("Onboarding, Profile & Role Switching", () => {
  const app = createTestApp();
  let capturedOtp = "";
  let accessToken = "";

  beforeEach(async () => {
    await resetDatabase();
    capturedOtp = "";
    accessToken = "";
    vi.restoreAllMocks();
    vi.spyOn(emailQueue, "enqueueOtpEmail").mockImplementation(async (data) => {
      capturedOtp = data.otp;
    });

    await request(app)
      .post("/api/v1/auth/register")
      .send({ email: "onboard@example.com", password: "Password123!" });

    const verifyRes = await request(app)
      .post("/api/v1/auth/verify-otp")
      .send({ email: "onboard@example.com", otp: capturedOtp });

    accessToken = verifyRes.body.data.tokens.accessToken;
  });

  it("updates optional profile and completes traveller onboarding even if skipped", async () => {
    const profileRes = await request(app)
      .patch("/api/v1/auth/profile")
      .set("Authorization", `Bearer ${accessToken}`)
      .send({ name: "Tushar Talan", phone: "+919876543210", city: "Delhi" });

    expect(profileRes.status).toBe(200);
    expect(profileRes.body.data.user.city).toBe("Delhi");
    expect(profileRes.body.data.user.onboardingComplete).toBe(false);

    const onboardRes = await request(app)
      .post("/api/v1/auth/onboarding/traveller")
      .set("Authorization", `Bearer ${accessToken}`)
      .send({});

    expect(onboardRes.status).toBe(200);
    expect(onboardRes.body.data.user.onboardingComplete).toBe(true);
    expect(onboardRes.body.data.user.lastActiveRole).toBe("TRAVELLER");
    expect(onboardRes.body.data.user.name).toBe("Tushar Talan");
  });

  it("completes vendor onboarding with ON_HOLD payout status and allows role switching", async () => {
    await request(app)
      .post("/api/v1/auth/onboarding/traveller")
      .set("Authorization", `Bearer ${accessToken}`)
      .send({ fullName: "Dual User" });

    const vendorRes = await request(app)
      .post("/api/v1/auth/onboarding/vendor")
      .set("Authorization", `Bearer ${accessToken}`)
      .send({
        businessName: "Tushar Cabs",
        phone: "+919876543210",
        operatingCity: "Jaipur",
        services: ["CAB", "BUS"],
      });

    expect(vendorRes.status).toBe(200);
    expect(vendorRes.body.data.user.roles).toEqual(["TRAVELLER", "VENDOR"]);
    expect(vendorRes.body.data.user.payoutStatus).toBe("ON_HOLD");
    expect(vendorRes.body.data.user.lastActiveRole).toBe("VENDOR");

    const switchRes = await request(app)
      .patch("/api/v1/auth/active-role")
      .set("Authorization", `Bearer ${accessToken}`)
      .send({ role: "TRAVELLER" });

    expect(switchRes.status).toBe(200);
    expect(switchRes.body.data.user.lastActiveRole).toBe("TRAVELLER");

    const meRes = await request(app)
      .get("/api/v1/auth/me")
      .set("Authorization", `Bearer ${accessToken}`);

    expect(meRes.status).toBe(200);
    expect(meRes.body.data.user.lastActiveRole).toBe("TRAVELLER");
  });

  it("allows vendor onboarding with empty body using profile fallbacks", async () => {
    await request(app)
      .patch("/api/v1/auth/profile")
      .set("Authorization", `Bearer ${accessToken}`)
      .send({ name: "Fallback Business", phone: "+919811122233", city: "Shimla" });

    const vendorRes = await request(app)
      .post("/api/v1/auth/onboarding/vendor")
      .set("Authorization", `Bearer ${accessToken}`)
      .send({});

    expect(vendorRes.status).toBe(200);
    expect(vendorRes.body.data.user.roles).toContain("VENDOR");
    expect(vendorRes.body.data.user.lastActiveRole).toBe("VENDOR");
  });

  it("rejects switching to an unassigned role with 403", async () => {
    const res = await request(app)
      .patch("/api/v1/auth/active-role")
      .set("Authorization", `Bearer ${accessToken}`)
      .send({ role: "VENDOR" });

    expect(res.status).toBe(403);
  });
});
