import { z } from "zod";

export const searchQuerySchema = z
  .object({
    type: z
      .enum(["ALL", "ACCOMMODATION", "BUS", "CAB", "PACKAGE"])
      .default("ALL"),
    source: z.string().trim().min(1).max(100).optional(),
    destination: z.string().trim().min(1).max(100).optional(),
    q: z.string().trim().min(1).max(100).optional(),
    date: z.coerce.date().optional(),
    guests: z.coerce.number().int().min(1).max(50).optional(),
    minPrice: z.coerce.number().int().min(0).optional(),
    maxPrice: z.coerce.number().int().min(0).optional(),
    minRating: z.coerce.number().min(0).max(5).optional(),
    sortBy: z
      .enum(["price_asc", "price_desc", "rating_desc", "newest"])
      .default("rating_desc"),
    page: z.coerce.number().int().positive().default(1),
    limit: z.coerce.number().int().min(1).max(50).default(20),
  })
  .refine(
    (data) =>
      data.minPrice === undefined ||
      data.maxPrice === undefined ||
      data.minPrice <= data.maxPrice,
    {
      message: "minPrice cannot be greater than maxPrice",
      path: ["minPrice"],
    }
  );

export type SearchQuery = z.infer<typeof searchQuerySchema>;
