import { OAuth2Client } from "google-auth-library";
import { AppError } from "../../../shared/errors/app-error.js";
import { AuthSessionResponse } from "../auth.types.js";
import {
  createAuthIdentity,
  findByProvider,
} from "../repositories/auth-identity.repository.js";
import {
  createUser,
  findByEmail,
  markUserVerified,
  toAuthUserResponse,
} from "../repositories/user.repository.js";
import { RequestMeta } from "./auth.service.js";
import { createSessionAndTokens } from "./session.service.js";

let googleClient: OAuth2Client | null = null;

function getGoogleClient(): OAuth2Client {
  if (!googleClient) {
    googleClient = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);
  }
  return googleClient;
}

function getAllowedAudiences(): string[] {
  return [
    process.env.GOOGLE_CLIENT_ID,
    process.env.GOOGLE_ANDROID_CLIENT_ID,
    process.env.GOOGLE_IOS_CLIENT_ID,
  ]
    .map((id) => id?.trim())
    .filter((id): id is string => Boolean(id));
}

export async function authenticateWithGoogle(
  idToken: string,
  meta: RequestMeta = {}
): Promise<AuthSessionResponse> {
  const audiences = getAllowedAudiences();
  if (audiences.length === 0) {
    throw new AppError(500, "GOOGLE_NOT_CONFIGURED", "Google Sign-In is not configured");
  }

  let payload;
  try {
    const ticket = await getGoogleClient().verifyIdToken({
      idToken,
      audience: audiences,
    });
    payload = ticket.getPayload();
  } catch {
    throw new AppError(401, "INVALID_GOOGLE_TOKEN", "Invalid Google token");
  }

  if (!payload || !payload.sub || !payload.email) {
    throw new AppError(401, "INVALID_GOOGLE_TOKEN", "Invalid Google account payload");
  }

  if (!payload.email_verified) {
    throw new AppError(403, "GOOGLE_EMAIL_UNVERIFIED", "Google email is not verified");
  }

  const googleUserId = payload.sub;
  const email = payload.email.toLowerCase();

  const existingIdentity = await findByProvider("GOOGLE", googleUserId);
  let user = existingIdentity?.user ?? null;

  if (!user) {
    const existingUser = await findByEmail(email);
    if (existingUser) {
      user = existingUser.isVerified
        ? existingUser
        : await markUserVerified(existingUser.id);
      await createAuthIdentity(user.id, "GOOGLE", googleUserId);
    } else {
      user = await createUser({
        email,
        name: payload.name ?? undefined,
        isVerified: true,
      });
      await createAuthIdentity(user.id, "GOOGLE", googleUserId);
    }
  }

  const authUser = toAuthUserResponse(user);
  const tokens = await createSessionAndTokens(authUser, meta);

  return { user: authUser, tokens };
}
