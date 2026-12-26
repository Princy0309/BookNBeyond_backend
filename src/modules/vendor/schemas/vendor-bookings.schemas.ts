import { z } from "zod";
import { paginationQuerySchema } from "../../../shared/validation/common.schemas.js";

export const vendorBookingsQuerySchema = paginationQuerySchema.extend({
  status: z
    .enum(["RESERVED", "CONFIRMED", "FAILED", "SWAPPED", "CANCELLED", "COMPLETED"])
    .optional(),
  category: z.enum(["ACCOMMODATION", "BUS", "CAB", "PACKAGE"]).optional(),
});

export const legIdParamSchema = z.object({
  legId: z.string().uuid("Invalid booking leg ID format"),
});

export type VendorBookingsQuery = z.infer<typeof vendorBookingsQuerySchema>;
