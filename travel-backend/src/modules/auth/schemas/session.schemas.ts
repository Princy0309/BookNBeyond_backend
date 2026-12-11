import { z } from "zod";

const jwtFormatRegex = /^[A-Za-z0-9-_]+\.[A-Za-z0-9-_]+\.[A-Za-z0-9-_]+$/;

export const refreshTokenSchema = z.object({
  refreshToken: z
    .string({ required_error: "Refresh token is required" })
    .min(1, "Refresh token is required")
    .regex(jwtFormatRegex, "Invalid refresh token format"),
});

export const logoutSchema = refreshTokenSchema;

export const sessionIdParamSchema = z.object({
  sessionId: z.string().uuid("Invalid session id"),
});