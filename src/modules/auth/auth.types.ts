export type Role = "TRAVELLER" | "VENDOR" | "ADMIN";

export type VendorServiceType = "ACCOMMODATION" | "CAB" | "BUS" | "AGENCY";

export type AuthProvider = "EMAIL" | "GOOGLE";

export type PayoutStatus = "ON_HOLD" | "VERIFIED";

export interface TokenPayload {
  userId: string;
  email: string;
  roles: Role[];
  lastActiveRole: Role;
  onboardingComplete: boolean;
}

export interface RefreshTokenPayload {
  userId: string;
  sessionId: string;
  tokenId: string;
}

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
}

export interface AuthUserResponse {
  id: string;
  email: string;
  username: string | null;
  name: string | null;
  phone: string | null;
  city: string | null;
  isVerified: boolean;
  onboardingComplete: boolean;
  roles: Role[];
  lastActiveRole: Role;
  vendorServices: VendorServiceType[];
  payoutStatus: PayoutStatus | null;
}

export interface AuthSessionResponse {
  user: AuthUserResponse;
  tokens: TokenPair;
}

export interface RegisterRequest {
  email: string;
  password: string;
  username?: string;
}

export interface VerifyOtpRequest {
  email: string;
  otp: string;
}

export interface LoginRequest {
  identifier: string;
  password: string;
}

export interface GoogleAuthRequest {
  idToken: string;
}

export interface ForgotPasswordRequest {
  email: string;
}

export interface VerifyResetOtpRequest {
  email: string;
  otp: string;
}

export interface ResetPasswordRequest {
  resetToken: string;
  newPassword: string;
}

export interface RefreshTokenRequest {
  refreshToken: string;
}

export interface LogoutRequest {
  refreshToken: string;
  lastActiveRole?: Role;
}

export interface SwitchRoleRequest {
  role: Role;
}

export interface UpdateProfileRequest {
  name?: string;
  phone?: string;
  city?: string;
}

export interface TravellerOnboardingRequest {
  fullName?: string;
  phone?: string;
  city?: string;
  emergencyContact?: string;
}

export interface VendorOnboardingRequest {
  businessName?: string;
  phone?: string;
  operatingCity?: string;
  services?: VendorServiceType[];
  accommodationType?: string;
}
