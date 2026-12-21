import { z } from "zod";
import { paginationQuerySchema } from "../../../shared/validation/common.schemas.js";

export const legInputSchema = z.object({
  listingId: z.string().uuid(),
  quantity: z.number().int().min(1).max(20).default(1),
  startDate: z.coerce.date().optional(),
  endDate: z.coerce.date().optional(),
  selectedRoomTypeId: z.string().uuid().optional(),
  selectedSeatIds: z.array(z.string().uuid()).min(1).max(20).optional(),
});

export const createItinerarySchema = z.object({
  title: z.string().trim().min(2).max(160),
  idempotencyKey: z.string().trim().min(1).max(120).optional(),
  legs: z.array(legInputSchema).min(1).max(10),
});

export const confirmItinerarySchema = z.object({
  paymentRef: z.string().trim().min(1).max(120).optional(),
});

export const failLegSchema = z.object({
  failureReason: z.string().trim().min(3).max(500),
});

export const swapLegSchema = legInputSchema;

export const itineraryLegParamsSchema = z.object({
  id: z.string().uuid("Invalid itinerary ID format"),
  legId: z.string().uuid("Invalid leg ID format"),
});

export const listItinerariesQuerySchema = paginationQuerySchema.extend({
  status: z
    .enum(["RESERVED", "CONFIRMED", "PARTIALLY_FAILED", "CANCELLED", "COMPLETED"])
    .optional(),
});

export type LegInput = z.infer<typeof legInputSchema>;
export type CreateItineraryInput = z.infer<typeof createItinerarySchema>;
export type ConfirmItineraryInput = z.infer<typeof confirmItinerarySchema>;
export type FailLegInput = z.infer<typeof failLegSchema>;
export type SwapLegInput = z.infer<typeof swapLegSchema>;
export type ListItinerariesQuery = z.infer<typeof listItinerariesQuerySchema>;
