import { AppError } from "../../../shared/errors/app-error";
import { hashPassword, verifyPassword } from "../../../shared/security/crypto";
import {
  AuthSessionResponse,
  LoginRequest,
  RegisterRequest,
  VerifyOtpRequest,
} from "../auth.types";
import {
  createUser,
  findByEmail,
  findByIdentifier,
  findByUsername,
  markUserVerified,
  toAuthUserResponse,
  updateUnverifiedUser,
} from "../repositories/user.repository";
import * as otpService from "./otp.service";
import { createSessionAndTokens } from "./session.service";

export interface RequestMeta {
  deviceInfo?: string;
  ipAddress?: string;
}

export async function register(input: RegisterRequest): Promise<{ email: string }> {
  const email = input.email.trim().toLowerCase();
  const username = input.username?.trim().toLowerCase();

  const existingByEmail = await findByEmail(email);
  if (existingByEmail && existingByEmail.isVerified) {
    throw new AppError("Email is already registered", 409, "EMAIL_EXISTS");
  }

  if (username) {
    const existingByUsername = await findByUsername(username);
    if (
      existingByUsername &&
      existingByUsername.id !== existingByEmail?.id
    ) {
      throw new AppError("Username is already taken", 409, "USERNAME_EXISTS");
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
    throw new AppError("Account not found", 404, "USER_NOT_FOUND");
  }

  if (user.isVerified) {
    throw new AppError("Email is already verified", 400, "ALREADY_VERIFIED");
  }

  const status = await otpService.verifyOtp(email, input.otp, "VERIFY_OTP");

  if (status === "EXPIRED") {
    throw new AppError("OTP has expired. Please request a new one", 400, "OTP_EXPIRED");
  }
  if (status === "LOCKED") {
    throw new AppError("Too many failed OTP attempts. Please request a new OTP", 429, "OTP_LOCKED");
  }
  if (status !== "VERIFIED") {
    throw new AppError("Invalid OTP", 400, "INVALID_OTP");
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
    throw new AppError("Email is already verified", 400, "ALREADY_VERIFIED");
  }

  await otpService.issueOtp(email, "VERIFY_OTP");
}

export async function login(
  input: LoginRequest,
  meta: RequestMeta = {}
): Promise<AuthSessionResponse> {
  const user = await findByIdentifier(input.identifier);

  if (!user || !user.passwordHash) {
    throw new AppError("Invalid email/username or password", 401, "INVALID_CREDENTIALS");
  }

  const isMatch = await verifyPassword(input.password, user.passwordHash);
  if (!isMatch) {
    throw new AppError("Invalid email/username or password", 401, "INVALID_CREDENTIALS");
  }

  if (!user.isVerified) {
    await otpService.issueOtp(user.email, "VERIFY_OTP");
    throw new AppError(
      "Email is not verified. A new OTP has been sent to your email",
      403,
      "EMAIL_NOT_VERIFIED"
    );
  }

  const authUser = toAuthUserResponse(user);
  const tokens = await createSessionAndTokens(authUser, meta);

  return { user: authUser, tokens };
}
