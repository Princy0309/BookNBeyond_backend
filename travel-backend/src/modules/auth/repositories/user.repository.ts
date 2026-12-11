import { prisma } from "../../../shared/database/prisma.js";
import { AuthUserResponse, Role, VendorServiceType } from "../auth.types.js";

const userProfileInclude = {
  travellerProfile: true,
  vendorProfile: true,
};

export interface CreateUserInput {
  email: string;
  username?: string;
  passwordHash?: string;
  name?: string;
  phone?: string;
  isVerified?: boolean;
}

export interface UpdateUnverifiedUserInput {
  username?: string;
  passwordHash: string;
  name?: string;
}

export async function findById(id: string) {
  return prisma.user.findUnique({
    where: { id },
    include: userProfileInclude,
  });
}

export async function findByEmail(email: string) {
  return prisma.user.findUnique({
    where: { email: email.toLowerCase() },
    include: userProfileInclude,
  });
}

export async function findByUsername(username: string) {
  return prisma.user.findUnique({
    where: { username: username.toLowerCase() },
    include: userProfileInclude,
  });
}

export async function findByIdentifier(identifier: string) {
  const normalized = identifier.trim().toLowerCase();
  return prisma.user.findFirst({
    where: {
      OR: [{ email: normalized }, { username: normalized }],
    },
    include: userProfileInclude,
  });
}

export async function createUser(input: CreateUserInput) {
  return prisma.user.create({
    data: {
      email: input.email.toLowerCase(),
      username: input.username ? input.username.toLowerCase() : null,
      passwordHash: input.passwordHash ?? null,
      name: input.name ?? null,
      phone: input.phone ?? null,
      isVerified: input.isVerified ?? false,
    },
    include: userProfileInclude,
  });
}

export async function updateUnverifiedUser(id: string, input: UpdateUnverifiedUserInput) {
  return prisma.user.update({
    where: { id },
    data: {
      username: input.username !== undefined ? input.username.toLowerCase() : undefined,
      passwordHash: input.passwordHash,
      name: input.name !== undefined ? input.name : undefined,
    },
    include: userProfileInclude,
  });
}

export async function markUserVerified(id: string) {
  return prisma.user.update({
    where: { id },
    data: { isVerified: true },
    include: userProfileInclude,
  });
}

export async function updateUserPassword(id: string, passwordHash: string) {
  return prisma.user.update({
    where: { id },
    data: { passwordHash },
    include: userProfileInclude,
  });
}

export async function updateBasicProfile(
  id: string,
  input: { name?: string; phone?: string; city?: string }
) {
  return prisma.user.update({
    where: { id },
    data: {
      name: input.name !== undefined ? input.name : undefined,
      phone: input.phone !== undefined ? input.phone : undefined,
      city: input.city !== undefined ? input.city : undefined,
    },
    include: userProfileInclude,
  });
}

export async function updateLastActiveRole(id: string, role: Role) {
  return prisma.user.update({
    where: { id },
    data: { lastActiveRole: role },
    include: userProfileInclude,
  });
}

export function deriveUserRoles(user: {
  isAdmin: boolean;
  travellerProfile: unknown | null;
  vendorProfile: unknown | null;
}): Role[] {
  const roles: Role[] = [];
  if (user.travellerProfile) {
    roles.push("TRAVELLER");
  }
  if (user.vendorProfile) {
    roles.push("VENDOR");
  }
  if (user.isAdmin) {
    roles.push("ADMIN");
  }
  if (roles.length === 0) {
    roles.push("TRAVELLER");
  }
  return roles;
}

export function toAuthUserResponse(user: {
  id: string;
  email: string;
  username: string | null;
  name: string | null;
  phone: string | null;
  city: string | null;
  isVerified: boolean;
  onboardingComplete: boolean;
  lastActiveRole: Role;
  isAdmin: boolean;
  travellerProfile: unknown | null;
  vendorProfile: {
    services: VendorServiceType[];
    payoutStatus: "ON_HOLD" | "VERIFIED";
  } | null;
}): AuthUserResponse {
  return {
    id: user.id,
    email: user.email,
    username: user.username,
    name: user.name,
    phone: user.phone,
    city: user.city,
    isVerified: user.isVerified,
    onboardingComplete: user.onboardingComplete,
    roles: deriveUserRoles(user),
    lastActiveRole: user.lastActiveRole,
    vendorServices: user.vendorProfile?.services ?? [],
    payoutStatus: user.vendorProfile?.payoutStatus ?? null,
  };
}
