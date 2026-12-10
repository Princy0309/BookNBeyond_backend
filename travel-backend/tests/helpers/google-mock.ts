import { OAuth2Client } from "google-auth-library";
import { vi } from "vitest";

export interface MockGooglePayload {
  sub: string;
  email: string;
  email_verified?: boolean;
  name?: string;
}

export function mockGoogleVerifyIdToken(payload: MockGooglePayload | Error) {
  return vi.spyOn(OAuth2Client.prototype, "verifyIdToken").mockImplementation(async () => {
    if (payload instanceof Error) {
      throw payload;
    }
    return {
      getPayload: () => ({
        sub: payload.sub,
        email: payload.email,
        email_verified: payload.email_verified ?? true,
        name: payload.name ?? "Test Google User",
      }),
    } as never;
  });
}

export function restoreGoogleMocks() {
  vi.restoreAllMocks();
}
