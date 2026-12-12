import { z } from "zod";

export const registerSchema = z.object({
  email: z.string().trim().email().max(255),
  password: z
    .string()
    .min(8)
    .max(128)
    .regex(/[A-Z]/, "Password must contain at least one uppercase letter")
    .regex(/[a-z]/, "Password must contain at least one lowercase letter")
    .regex(/[0-9]/, "Password must contain at least one number")
    .regex(/[^a-zA-Z0-9]/, "Password must contain at least one special character"),
  username: z
    .string()
    .trim()
    .min(3)
    .max(30)
    .regex(/^[a-zA-Z0-9_]+$/, "Username can only contain letters, numbers, and underscores")
    .optional(),
});

export const verifyOtpSchema = z.object({
  email: z.string().trim().email().max(255),
  otp: z.string().trim().regex(/^\d{6}$/, "OTP must be 6 digits"),
});

export const resendOtpSchema = z.object({
  email: z.string().trim().email().max(255),
});

export const loginSchema = z
  .object({
    identifier: z.string().trim().min(3).max(255).optional(),
    email: z.string().trim().email().max(255).optional(),
    username: z.string().trim().min(3).max(255).optional(),
    password: z.string().min(1).max(128),
  })
  .refine((data) => Boolean(data.identifier || data.email || data.username), {
    message: "Email, username, or identifier is required",
    path: ["identifier"],
  })
  .transform((data) => ({
    identifier: (data.identifier ?? data.email ?? data.username)!,
    password: data.password,
  }));
