import { AppError } from "../../../shared/errors/app-error.js";
import { hashPassword, verifyPassword } from "../../../shared/security/crypto.js";
import {
  AuthSessionResponse,
  LoginRequest,
  RegisterRequest,
  VerifyOtpRequest,
} from "../auth.types.js";
import {
  createUser,
  findByEmail,
  findByIdentifier,
  findByUsername,
  markUserVerified,
  toAuthUserResponse,
  updateUnverifiedUser,
} from "../repositories/user.repository.js";
import * as otpService from "./otp.service.js";
import { createSessionAndTokens } from "./session.service.js";

export interface RequestMeta {
  deviceInfo?: string;
  ipAddress?: string;
}

export async function register(input: RegisterRequest): Promise<{ email: string }> {
  const email = input.email.trim().toLowerCase();
  const username = input.username?.trim().toLowerCase();

  const existingByEmail = await findByEmail(email);
  if (existingByEmail && existingByEmail.isVerified) {
    throw new AppError(409, "EMAIL_EXISTS", "Email is already registered");
  }

  if (username) {
    const existingByUsername = await findByUsername(username);
    if (
      existingByUsername &&
      existingByUsername.id !== existingByEmail?.id
    ) {
      throw new AppError(409, "USERNAME_EXISTS", "Username is already taken");
    }
  }

  const passwordHash = await hashPassword(input.password);

  if (existingByEmail && !existingByEmail.isVerified) {
    await updateUnverifiedUser(existingByEmail.id, {
      username,
      passwordHash,
    });
  } else {
    await createUser({
      email,
      username,
      passwordHash,
      isVerified: false,
    });
  }

  await otpService.issueOtp(email, "VERIFY_OTP");

  return { email };
}

export async function verifyRegistrationOtp(
  input: VerifyOtpRequest,
  meta: RequestMeta = {}
): Promise<AuthSessionResponse> {
  const email = input.email.trim().toLowerCase();
  const user = await findByEmail(email);

  if (!user) {
    throw new AppError(404, "USER_NOT_FOUND", "Account not found");
  }

  if (user.isVerified) {
    throw new AppError(400, "ALREADY_VERIFIED", "Email is already verified");
  }

  const status = await otpService.verifyOtp(email, input.otp, "VERIFY_OTP");

  if (status === "EXPIRED") {
    throw new AppError(400, "OTP_EXPIRED", "OTP has expired. Please request a new one");
  }
  if (status === "LOCKED") {
    throw new AppError(429, "OTP_LOCKED", "Too many failed OTP attempts. Please request a new OTP");
  }
  if (status !== "VERIFIED") {
    throw new AppError(400, "INVALID_OTP", "Invalid OTP");
  }

  const verifiedUser = await markUserVerified(user.id);
  const authUser = toAuthUserResponse(verifiedUser);
  const tokens = await createSessionAndTokens(authUser, meta);

  return { user: authUser, tokens };
}

export async function resendRegistrationOtp(emailInput: string): Promise<void> {
  const email = emailInput.trim().toLowerCase();
  const user = await findByEmail(email);

  if (!user) {
    return;
  }

  if (user.isVerified) {
    throw new AppError(400, "ALREADY_VERIFIED", "Email is already verified");
  }

  await otpService.issueOtp(email, "VERIFY_OTP");
}

export async function login(
  input: LoginRequest,
  meta: RequestMeta = {}
): Promise<AuthSessionResponse> {
  const user = await findByIdentifier(input.identifier);

  if (!user || !user.passwordHash) {
    throw new AppError(401, "INVALID_CREDENTIALS", "Invalid email/username or password");
  }

  const isMatch = await verifyPassword(input.password, user.passwordHash);
  if (!isMatch) {
    throw new AppError(401, "INVALID_CREDENTIALS", "Invalid email/username or password");
  }

  if (!user.isVerified) {
    await otpService.issueOtp(user.email, "VERIFY_OTP");
    throw new AppError(
      403,
      "EMAIL_NOT_VERIFIED",
      "Email is not verified. A new OTP has been sent to your email"
    );
  }

  const authUser = toAuthUserResponse(user);
  const tokens = await createSessionAndTokens(authUser, meta);

  return { user: authUser, tokens };
}
