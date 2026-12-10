import { describe, expect, it } from "vitest";
import {
  generateOtp,
  generateSecureToken,
  hashPassword,
  hashToken,
  timingSafeEqualHex,
  verifyPassword,
} from "../../../src/shared/security/crypto.js";

describe("crypto utilities", () => {
  it("hashes and verifies passwords accurately", async () => {
    const hash = await hashPassword("StrongPass1");
    expect(hash).not.toBe("StrongPass1");
    expect(await verifyPassword("StrongPass1", hash)).toBe(true);
    expect(await verifyPassword("WrongPass1", hash)).toBe(false);
  });

  it("generates numeric OTP of requested length", () => {
    const otp = generateOtp(6);
    expect(otp).toMatch(/^\d{6}$/);
  });

  it("produces deterministic sha256 token hashes and safe hex comparison", () => {
    const token = generateSecureToken(16);
    expect(token).toHaveLength(32);

    const h1 = hashToken(token);
    const h2 = hashToken(token);
    expect(h1).toBe(h2);
    expect(timingSafeEqualHex(h1, h2)).toBe(true);
    expect(timingSafeEqualHex(h1, hashToken("different"))).toBe(false);
    expect(timingSafeEqualHex(h1, "abcd")).toBe(false);
  });
});
