import { prisma } from "../../../shared/database/prisma.js";
import {
  TravellerOnboardingRequest,
  VendorOnboardingRequest,
} from "../auth.types.js";

const userProfileInclude = {
  travellerProfile: true,
  vendorProfile: true,
};

export async function upsertTravellerProfile(
  userId: string,
  input: TravellerOnboardingRequest,
  fallbackUser: { name: string | null; phone: string | null; city: string | null }
) {
  const fullName = input.fullName ?? fallbackUser.name ?? "Traveller";
  const phone = input.phone ?? fallbackUser.phone ?? null;
  const city = input.city ?? fallbackUser.city ?? null;

  return prisma.$transaction(async (tx) => {
    await tx.travellerProfile.upsert({
      where: { userId },
      create: {
        userId,
        fullName,
        phone,
        city,
        emergencyContact: input.emergencyContact ?? null,
      },
      update: {
        fullName,
        phone,
        city,
        emergencyContact: input.emergencyContact ?? null,
      },
    });

    return tx.user.update({
      where: { id: userId },
      data: {
        name: fullName,
        phone: phone ?? undefined,
        city: city ?? undefined,
        onboardingComplete: true,
        lastActiveRole: "TRAVELLER",
      },
      include: userProfileInclude,
    });
  });
}

export async function upsertVendorProfile(
  userId: string,
  input: VendorOnboardingRequest,
  fallbackUser: { name: string | null; phone: string | null; city: string | null }
) {
  const businessName = input.businessName ?? fallbackUser.name ?? "Vendor";
  const phone = input.phone ?? fallbackUser.phone ?? "";
  const operatingCity = input.operatingCity ?? fallbackUser.city ?? "";
  const services = input.services ?? [];

  return prisma.$transaction(async (tx) => {
    await tx.vendorProfile.upsert({
      where: { userId },
      create: {
        userId,
        businessName,
        phone,
        operatingCity,
        services,
        accommodationType: input.accommodationType ?? null,
      },
      update: {
        businessName,
        phone,
        operatingCity,
        services,
        accommodationType: input.accommodationType ?? null,
      },
    });

    return tx.user.update({
      where: { id: userId },
      data: {
        onboardingComplete: true,
        lastActiveRole: "VENDOR",
      },
      include: userProfileInclude,
    });
  });
}
