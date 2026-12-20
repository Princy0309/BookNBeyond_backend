import { z } from "zod";

const checkpointInputSchema = z.object({
  name: z.string().trim().min(2).max(120),
  stage: z.string().trim().min(2).max(60).default("STOP"),
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
  scheduledAt: z.coerce.date().optional(),
});

export const createTrackingSchema = z.object({
  listingId: z.string().uuid(),
  bookingRef: z.string().trim().min(1).max(120).optional(),
  etaMinutes: z.number().int().min(0).max(10080).optional(),
  checkpoints: z.array(checkpointInputSchema).min(2).max(50).optional(),
});

export const updateLocationSchema = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  etaMinutes: z.number().int().min(0).max(10080).optional(),
});

export const advanceMilestoneSchema = z.object({
  etaMinutes: z.number().int().min(0).max(10080).optional(),
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
});

export type CreateTrackingInput = z.infer<typeof createTrackingSchema>;
export type UpdateLocationInput = z.infer<typeof updateLocationSchema>;
export type AdvanceMilestoneInput = z.infer<typeof advanceMilestoneSchema>;
