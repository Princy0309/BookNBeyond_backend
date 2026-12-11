import { beforeEach, describe, expect, it, vi } from "vitest";
import * as userRepo from "../../../src/modules/auth/repositories/user.repository.js";
import * as otpService from "../../../src/modules/auth/services/otp.service.js";
import * as passwordResetService from "../../../src/modules/auth/services/password-reset.service.js";
import * as sessionService from "../../../src/modules/auth/services/session.service.js";

vi.mock("../../../src/shared/redis/client.js", () => ({
  redis: null,
}));

describe("password reset service", () => {
  const mockUser = {
    id: "user-1",
    email: "reset@example.com",
    username: "resetuser",
    passwordHash: "old-hash",
    name: "Reset User",
    phone: null,
    city: null,
    isVerified: true,
    onboardingComplete: true,
    lastActiveRole: "TRAVELLER" as const,
    isAdmin: false,
    createdAt: new Date(),
    updatedAt: new Date(),
    travellerProfile: { id: "tp-1" },
    vendorProfile: null,
  };

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("issues reset token on valid OTP and updates password", async () => {
    vi.spyOn(userRepo, "findByEmail").mockResolvedValue(mockUser as never);
    vi.spyOn(userRepo, "findById").mockResolvedValue(mockUser as never);
    vi.spyOn(userRepo, "updateUserPassword").mockResolvedValue(mockUser as never);
    vi.spyOn(otpService, "verifyOtp").mockResolvedValue("VERIFIED");
    vi.spyOn(sessionService, "revokeAllUserSessions").mockResolvedValue();
    vi.spyOn(sessionService, "createSessionAndTokens").mockResolvedValue({
      accessToken: "acc",
      refreshToken: "ref",
    });

    const { resetToken } = await passwordResetService.verifyResetOtp("reset@example.com", "123456");
    expect(resetToken).toBeTruthy();

    const session = await passwordResetService.resetPassword(resetToken, "NewPass123");
    expect(session.tokens.accessToken).toBe("acc");
    expect(sessionService.revokeAllUserSessions).toHaveBeenCalledWith("user-1");
  });

  it("rejects invalid reset token", async () => {
    await expect(
      passwordResetService.resetPassword("invalid-token-value", "NewPass123")
    ).rejects.toThrow("Reset token is invalid or expired");
  });
});
