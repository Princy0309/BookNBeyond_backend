import { beforeEach, describe, expect, it, vi } from "vitest";
import * as emailQueue from "../../../src/infrastructure/email/email.queue.js";
import * as otpService from "../../../src/modules/auth/services/otp.service.js";

vi.mock("../../../src/shared/redis/client.js", () => ({
  redis: null,
}));

describe("otp service", () => {
  beforeEach(async () => {
    vi.restoreAllMocks();
    vi.spyOn(emailQueue, "enqueueOtpEmail").mockResolvedValue();
    await otpService.clearOtp("otp-test@example.com", "VERIFY_OTP");
  });

  it("issues and verifies a valid OTP", async () => {
    const otp = await otpService.issueOtp("otp-test@example.com", "VERIFY_OTP");
    expect(otp).toMatch(/^\d{6}$/);

    const status = await otpService.verifyOtp("otp-test@example.com", otp, "VERIFY_OTP");
    expect(status).toBe("VERIFIED");

    const reused = await otpService.verifyOtp("otp-test@example.com", otp, "VERIFY_OTP");
    expect(reused).toBe("EXPIRED");
  });

  it("locks OTP after 5 invalid attempts", async () => {
    await otpService.issueOtp("otp-test@example.com", "VERIFY_OTP");

    for (let i = 0; i < 4; i++) {
      const status = await otpService.verifyOtp("otp-test@example.com", "000000", "VERIFY_OTP");
      expect(["INVALID", "VERIFIED"]).toContain(status);
    }

    const fifth = await otpService.verifyOtp("otp-test@example.com", "000000", "VERIFY_OTP");
    expect(fifth).toBe("LOCKED");
  });
});
