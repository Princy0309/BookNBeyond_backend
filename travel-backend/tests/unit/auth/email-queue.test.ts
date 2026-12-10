import { describe, expect, it, vi } from "vitest";
import { enqueueOtpEmail } from "../../../src/infrastructure/email/email.queue.js";
import * as emailService from "../../../src/infrastructure/email/email.service.js";

describe("email queue", () => {
  it("falls back to direct sendOtpEmail when Redis queue is not active", async () => {
    const spy = vi.spyOn(emailService, "sendOtpEmail").mockResolvedValue();

    await enqueueOtpEmail({
      to: "user@example.com",
      otp: "654321",
      purpose: "VERIFY_OTP",
      expiresInMinutes: 10,
    });

    expect(spy).toHaveBeenCalledWith("user@example.com", "654321", "VERIFY_OTP", 10);
  });
});
