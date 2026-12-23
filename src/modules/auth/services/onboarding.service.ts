import { AppError } from "../../../shared/errors/app-error.js";
import {
  AuthSessionResponse,
  AuthUserResponse,
  Role,
  TravellerOnboardingRequest,
  UpdateProfileRequest,
  VendorOnboardingRequest,
} from "../auth.types.js";
import {
  upsertTravellerProfile,
  upsertVendorProfile,
} from "../repositories/profile.repository.js";
import {
  deriveUserRoles,
  findById,
  toAuthUserResponse,
  updateBasicProfile,
  updateLastActiveRole,
} from "../repositories/user.repository.js";
import { RequestMeta } from "./auth.service.js";
import { createSessionAndTokens } from "./session.service.js";

export async function getCurrentUser(userId: string): Promise<AuthUserResponse> {
  const existing = await findById(userId);
  if (!existing) {
    throw new AppError(404, "USER_NOT_FOUND", "User not found");
  }
  return toAuthUserResponse(existing);
}

export async function updateProfile(
  userId: string,
  input: UpdateProfileRequest
): Promise<AuthUserResponse> {
  const existing = await findById(userId);
  if (!existing) {
    throw new AppError(404, "USER_NOT_FOUND", "User not found");
  }

  const updatedUser = await updateBasicProfile(userId, input);
  return toAuthUserResponse(updatedUser);
}

export async function completeTravellerOnboarding(
  userId: string,
  input: TravellerOnboardingRequest,
  meta: RequestMeta = {}
): Promise<AuthSessionResponse> {
  const existing = await findById(userId);
  if (!existing) {
    throw new AppError(404, "USER_NOT_FOUND", "User not found");
  }
  if (!existing.isVerified) {
    throw new AppError(403, "EMAIL_NOT_VERIFIED", "Please verify your email first");
  }

  const updatedUser = await upsertTravellerProfile(userId, input, {
    name: existing.name,
    phone: existing.phone,
    city: existing.city,
  });
  const authUser = toAuthUserResponse(updatedUser);
  const tokens = await createSessionAndTokens(authUser, meta);

  return { user: authUser, tokens };
}

export async function completeVendorOnboarding(
  userId: string,
  input: VendorOnboardingRequest,
  meta: RequestMeta = {}
): Promise<AuthSessionResponse> {
  const existing = await findById(userId);
  if (!existing) {
    throw new AppError(404, "USER_NOT_FOUND", "User not found");
  }
  if (!existing.isVerified) {
    throw new AppError(403, "EMAIL_NOT_VERIFIED", "Please verify your email first");
  }

  const updatedUser = await upsertVendorProfile(userId, input, {
    name: existing.name,
    phone: existing.phone,
    city: existing.city,
  });
  const authUser = toAuthUserResponse(updatedUser);
  const tokens = await createSessionAndTokens(authUser, meta);

  return { user: authUser, tokens };
}

export async function switchActiveRole(
  userId: string,
  role: Role,
  meta: RequestMeta = {}
): Promise<AuthSessionResponse> {
  const existing = await findById(userId);
  if (!existing) {
    throw new AppError(404, "USER_NOT_FOUND", "User not found");
  }

  const roles = deriveUserRoles(existing);
  if (!roles.includes(role)) {
    throw new AppError(403, "ROLE_NOT_ASSIGNED", "You do not have access to this role");
  }

  const updatedUser = await updateLastActiveRole(userId, role);
  const authUser = toAuthUserResponse(updatedUser);
  const tokens = await createSessionAndTokens(authUser, meta);

  return { user: authUser, tokens };
}
