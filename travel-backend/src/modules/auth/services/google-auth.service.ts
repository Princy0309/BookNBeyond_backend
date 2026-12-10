import { OAuth2Client } from "google-auth-library";
import { AppError } from "../../../shared/errors/app-error";
import { AuthSessionResponse } from "../auth.types";
import {
  createAuthIdentity,
  findByProvider,
} from "../repositories/auth-identity.repository";
import {
  createUser,
  findByEmail,
  markUserVerified,
  toAuthUserResponse,
} from "../repositories/user.repository";
import { RequestMeta } from "./auth.service";
import { createSessionAndTokens } from "./session.service";

let googleClient: OAuth2Client | null = null;

function getGoogleClient(): OAuth2Client {
  if (!googleClient) {
    googleClient = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);
  }
  return googleClient;
}

export async function authenticateWithGoogle(
  idToken: string,
  meta: RequestMeta = {}
): Promise<AuthSessionResponse> {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  if (!clientId) {
    throw new AppError("Google Sign-In is not configured", 500, "GOOGLE_NOT_CONFIGURED");
  }

  let payload;
  try {
    const ticket = await getGoogleClient().verifyIdToken({
      idToken,
      audience: clientId,
    });
    payload = ticket.getPayload();
  } catch {
    throw new AppError("Invalid Google token", 401, "INVALID_GOOGLE_TOKEN");
  }

  if (!payload || !payload.sub || !payload.email) {
    throw new AppError("Invalid Google account payload", 401, "INVALID_GOOGLE_TOKEN");
  }

  if (!payload.email_verified) {
    throw new AppError("Google email is not verified", 403, "GOOGLE_EMAIL_UNVERIFIED");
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
