import { describe, expect, it } from "vitest";
import { registerSchema } from "../../../src/modules/auth/schemas/auth.schemas.js";
import { resetPasswordSchema } from "../../../src/modules/auth/schemas/password.schemas.js";

describe("password validation schemas", () => {
  it("accepts strong passwords on register and reset", () => {
    expect(
      registerSchema.safeParse({
        email: "user@example.com",
        password: "Password1!",
        username: "traveler_1",
      }).success
    ).toBe(true);

    expect(
      resetPasswordSchema.safeParse({
        resetToken: "a".repeat(32),
        newPassword: "NewPassword1!",
      }).success
    ).toBe(true);
  });

  it("rejects weak passwords missing uppercase, lowercase, number, or length", () => {
    expect(
      registerSchema.safeParse({ email: "user@example.com", password: "password1" }).success
    ).toBe(false);
    expect(
      registerSchema.safeParse({ email: "user@example.com", password: "PASSWORD1" }).success
    ).toBe(false);
    expect(
      registerSchema.safeParse({ email: "user@example.com", password: "Password" }).success
    ).toBe(false);
    expect(
      registerSchema.safeParse({ email: "user@example.com", password: "Pass1" }).success
    ).toBe(false);
    expect(
      registerSchema.safeParse({ email: "user@example.com", password: "Password1" }).success
    ).toBe(false);
  });
});
