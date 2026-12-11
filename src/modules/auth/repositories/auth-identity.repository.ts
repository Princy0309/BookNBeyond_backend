import { prisma } from "../../../shared/database/prisma.js";
import { AuthProvider } from "../auth.types.js";

export async function findByProvider(provider: AuthProvider, providerUserId: string) {
  return prisma.authIdentity.findUnique({
    where: {
      provider_providerUserId: {
        provider,
        providerUserId,
      },
    },
    include: {
      user: {
        include: {
          travellerProfile: true,
          vendorProfile: true,
        },
      },
    },
  });
}

export async function createAuthIdentity(
  userId: string,
  provider: AuthProvider,
  providerUserId: string
) {
  return prisma.authIdentity.create({
    data: {
      userId,
      provider,
      providerUserId,
    },
  });
}

export async function findIdentitiesByUserId(userId: string) {
  return prisma.authIdentity.findMany({
    where: { userId },
  });
}
