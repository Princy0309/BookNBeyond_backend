import { z } from "zod";

export const applyVendorApplicationSchema = z.object({
    gstin: z.string().trim().min(15).max(15),
    addressLine: z.string().trim().min(3).max(200),
    city: z.string().trim().min(2).max(100),
    postalCode: z.string().trim().optional(),
    idempotencyKey: z.string().trim().min(1).optional(),
});