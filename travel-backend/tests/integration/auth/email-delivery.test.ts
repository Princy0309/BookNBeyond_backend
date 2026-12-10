import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import * as emailQueue from "../../../src/infrastructure/email/email.queue.js";
import { resetDatabase } from "../../helpers/db.helper.js";
import { createTestApp } from "../../helpers/test-app.js";

describe("Email Delivery Integration", () => {
  const app = createTestApp();

  beforeEach(async () => {
    await resetDatabase();
    vi.restoreAllMocks();
  });

  it("enqueues verification OTP email upon registration", async () => {
    const queueSpy = vi.spyOn(emailQueue, "enqueueOtpEmail").mockResolvedValue();

    const res = await request(app)
      .post("/api/auth/register")
      .send({ email: "mailcheck@example.com", password: "Password123!" });

    expect(res.status).toBe(201);
    expect(queueSpy).toHaveBeenCalledTimes(1);
    expect(queueSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        to: "mailcheck@example.com",
        purpose: "VERIFY_OTP",
      })
    );
  });
});
