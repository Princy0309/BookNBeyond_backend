import { z } from "zod";
import { paginationQuerySchema } from "../../../shared/validation/common.schemas.js";

const baseListingFields = {
  title: z.string().trim().min(3).max(160),
  description: z.string().trim().min(10).max(5000),
  city: z.string().trim().min(2).max(100),
  state: z.string().trim().min(2).max(100),
  addressLine: z.string().trim().min(3).max(255).optional(),
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
  images: z.array(z.string().trim().url()).max(10).default([]),
  isActive: z.boolean().default(true),
};

const roomTypeInputSchema = z.object({
  name: z.string().trim().min(2).max(100),
  capacity: z.number().int().min(1).max(20),
  totalRooms: z.number().int().min(1).max(500),
  pricePerNight: z.number().int().positive(),
  amenities: z.array(z.string().trim().min(1).max(50)).max(20).default([]),
});

const busSeatInputSchema = z.object({
  seatNumber: z.string().trim().min(1).max(10),
  seatClass: z.string().trim().min(1).max(30).default("STANDARD"),
  price: z.number().int().positive(),
});

const itineraryDaySchema = z.object({
  day: z.number().int().positive(),
  title: z.string().trim().min(2).max(160),
  description: z.string().trim().min(2).max(2000),
});

export const createListingSchema = z.discriminatedUnion("type", [
  z.object({
    ...baseListingFields,
    type: z.literal("ACCOMMODATION"),
    accommodationType: z.string().trim().min(2).max(60),
    checkInTime: z.string().trim().min(4).max(10).default("14:00"),
    checkOutTime: z.string().trim().min(4).max(10).default("11:00"),
    amenities: z.array(z.string().trim().min(1).max(50)).max(30).default([]),
    roomTypes: z.array(roomTypeInputSchema).min(1).max(20),
  }),
  z.object({
    ...baseListingFields,
    type: z.literal("BUS"),
    operatorName: z.string().trim().min(2).max(120),
    busType: z.string().trim().min(2).max(60),
    sourceCity: z.string().trim().min(2).max(100),
    destinationCity: z.string().trim().min(2).max(100),
    departureTime: z.coerce.date(),
    arrivalTime: z.coerce.date(),
    amenities: z.array(z.string().trim().min(1).max(50)).max(20).default([]),
    seats: z.array(busSeatInputSchema).min(1).max(100),
  }),
  z.object({
    ...baseListingFields,
    type: z.literal("CAB"),
    vehicleType: z.string().trim().min(2).max(60),
    vehicleModel: z.string().trim().min(2).max(80).optional(),
    seatingCapacity: z.number().int().min(1).max(20),
    baseFare: z.number().int().positive(),
    perKmRate: z.number().int().positive(),
    isAvailable: z.boolean().default(true),
  }),
  z.object({
    ...baseListingFields,
    type: z.literal("PACKAGE"),
    sourceCity: z.string().trim().min(2).max(100),
    destinationCity: z.string().trim().min(2).max(100),
    durationDays: z.number().int().min(1).max(60),
    startDate: z.coerce.date(),
    endDate: z.coerce.date(),
    maxGroupSize: z.number().int().min(1).max(200),
    pricePerPerson: z.number().int().positive(),
    inclusions: z.array(z.string().trim().min(1).max(100)).max(30).default([]),
    itinerary: z.array(itineraryDaySchema).min(1).max(60),
  }),
]);

export const updateListingSchema = z
  .object({
    title: z.string().trim().min(3).max(160).optional(),
    description: z.string().trim().min(10).max(5000).optional(),
    city: z.string().trim().min(2).max(100).optional(),
    state: z.string().trim().min(2).max(100).optional(),
    addressLine: z.string().trim().min(3).max(255).optional(),
    latitude: z.number().min(-90).max(90).optional(),
    longitude: z.number().min(-180).max(180).optional(),
    images: z.array(z.string().trim().url()).max(10).optional(),
    isActive: z.boolean().optional(),
    isAvailable: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field must be provided for update",
  });

export const vendorListingsQuerySchema = paginationQuerySchema.extend({
  type: z.enum(["ACCOMMODATION", "BUS", "CAB", "PACKAGE"]).optional(),
  isActive: z
    .enum(["true", "false"])
    .transform((v) => v === "true")
    .optional(),
});

export const roomUpdateParamsSchema = z.object({
  id: z.string().uuid("Invalid listing ID format"),
  roomId: z.string().uuid("Invalid room ID format"),
});

export const updateRoomTypeSchema = z
  .object({
    name: z.string().trim().min(2).max(100).optional(),
    capacity: z.number().int().min(1).max(20).optional(),
    totalRooms: z.number().int().min(0).max(500).optional(),
    pricePerNight: z.number().int().positive().optional(),
    amenities: z.array(z.string().trim().min(1).max(50)).max(20).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field must be provided for room update",
  });

export type CreateListingInput = z.infer<typeof createListingSchema>;
export type UpdateListingInput = z.infer<typeof updateListingSchema>;
export type UpdateRoomTypeInput = z.infer<typeof updateRoomTypeSchema>;
export type VendorListingsQuery = z.infer<typeof vendorListingsQuerySchema>;
