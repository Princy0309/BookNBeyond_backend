import { z } from "zod";

const internationalPhoneRegex = /^\+?[1-9]\d{9,14}$/;

export const updateProfileSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  phone: z
    .string()
    .trim()
    .regex(internationalPhoneRegex, "Phone must be a valid international number (10-15 digits)")
    .optional(),
  city: z.string().trim().min(2).max(100).optional(),
});

export const travellerOnboardingSchema = z.object({
  fullName: z.string().trim().min(2).max(100).optional(),
  phone: z
    .string()
    .trim()
    .regex(internationalPhoneRegex, "Phone must be a valid international number (10-15 digits)")
    .optional(),
  city: z.string().trim().min(2).max(100).optional(),
  emergencyContact: z
    .string()
    .trim()
    .regex(internationalPhoneRegex, "Emergency contact must be a valid international number")
    .optional(),
});

export const vendorOnboardingSchema = z.object({
  businessName: z.string().trim().min(2).max(120).optional(),
  phone: z
    .string()
    .trim()
    .regex(internationalPhoneRegex, "Phone must be a valid international number (10-15 digits)")
    .optional(),
  operatingCity: z.string().trim().min(2).max(100).optional(),
  services: z
    .array(z.enum(["ACCOMMODATION", "CAB", "BUS", "AGENCY"]))
    .min(1, "Select at least one service")
    .optional(),
  accommodationType: z.string().trim().min(2).max(60).optional(),
});

export const switchRoleSchema = z.object({
  role: z.enum(["TRAVELLER", "VENDOR", "ADMIN"]),
});
