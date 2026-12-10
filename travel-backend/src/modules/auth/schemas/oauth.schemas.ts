import { z } from "zod";

export const googleAuthSchema = z.object({
  idToken: z.string().trim().min(10, "Invalid Google ID token"),
});
