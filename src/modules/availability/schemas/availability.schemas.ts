import { z } from "zod";
import { normalizeToMidnightUTC } from "../utils/date-overlap.util.js";

export const availabilityQuerySchema = z
    .object({
        startDate: z.coerce.date().optional(),
        endDate: z.coerce.date().optional(),
    })
    .refine(
        (data) => Boolean(data.startDate) === Boolean(data.endDate),
        {
            message: "Both startDate and endDate must be provided together",
            path: ["endDate"],
        }
    )
    .refine(
        (data) => {
            if (!data.startDate || !data.endDate) {
                return true;
            }
            return normalizeToMidnightUTC(data.endDate) > normalizeToMidnightUTC(data.startDate);
        },
        {
            message: "endDate must be at least one day after startDate",
            path: ["endDate"],
        }
    );

export type AvailabilityQuery = z.infer<typeof availabilityQuerySchema>;