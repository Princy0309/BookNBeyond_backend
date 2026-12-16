import { z } from "zod";

export const listApplicationsQuerySchema = z.object({
    status: z.enum(["PENDING", "VERIFIED", "REJECTED"]).optional(),
    cursor: z.string().uuid().optional(),
    limit: z.coerce.number().int().min(1).max(50).default(20),
});

export const rejectApplicationSchema = z.object({
    rejectionReason: z.string().trim().min(10).max(500),
});