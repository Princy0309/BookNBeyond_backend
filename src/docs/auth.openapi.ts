export const authOpenApiSpec = {
  openapi: "3.0.3",
  info: {
    title: "BookNBeyond Auth API",
    version: "1.0.0",
    description:
      "Authentication, OTP verification, Google OAuth, password reset, multi-device sessions, and role onboarding endpoints.",
  },
  servers: [
    {
      url: "/api/v1",
      description: "API v1",
    },
  ],
  tags: [
    { name: "Auth", description: "Registration, OTP verification, and login" },
    { name: "OAuth", description: "Google OAuth authentication" },
    { name: "Password", description: "Forgot, verify reset OTP, and reset password" },
    { name: "Sessions", description: "Token refresh, logout, and active session management" },
    { name: "Onboarding", description: "Current user profile, onboarding, and role switching" },
  ],
  components: {
    securitySchemes: {
      bearerAuth: {
        type: "http",
        scheme: "bearer",
        bearerFormat: "JWT",
      },
    },
    schemas: {
      AuthTokens: {
        type: "object",
        properties: {
          accessToken: { type: "string" },
          refreshToken: { type: "string" },
        },
        required: ["accessToken", "refreshToken"],
      },
      ErrorResponse: {
        type: "object",
        properties: {
          success: { type: "boolean", example: false },
          error: {
            type: "object",
            properties: {
              code: { type: "string" },
              message: { type: "string" },
              details: { type: "object", nullable: true },
              requestId: { type: "string" },
            },
            required: ["code", "message"],
          },
        },
      },
      RegisterRequest: {
        type: "object",
        required: ["email", "password"],
        properties: {
          email: { type: "string", format: "email", maxLength: 255, example: "user@example.com" },
          password: {
            type: "string",
            minLength: 8,
            maxLength: 128,
            example: "Password123!",
          },
          username: {
            type: "string",
            minLength: 3,
            maxLength: 30,
            pattern: "^[a-zA-Z0-9_]+$",
            example: "tushar_01",
          },
        },
      },
      VerifyOtpRequest: {
        type: "object",
        required: ["email", "otp"],
        properties: {
          email: { type: "string", format: "email", example: "user@example.com" },
          otp: { type: "string", pattern: "^\\d{6}$", example: "123456" },
        },
      },
      ResendOtpRequest: {
        type: "object",
        required: ["email"],
        properties: {
          email: { type: "string", format: "email", example: "user@example.com" },
        },
      },
      LoginRequest: {
        type: "object",
        required: ["password"],
        properties: {
          identifier: { type: "string", minLength: 3, maxLength: 255, example: "user@example.com" },
          email: { type: "string", format: "email", maxLength: 255 },
          username: { type: "string", minLength: 3, maxLength: 255 },
          password: { type: "string", minLength: 1, maxLength: 128, example: "Password123!" },
        },
      },
      GoogleAuthRequest: {
        type: "object",
        required: ["idToken"],
        properties: {
          idToken: { type: "string", minLength: 10 },
        },
      },
      ForgotPasswordRequest: {
        type: "object",
        required: ["email"],
        properties: {
          email: { type: "string", format: "email", example: "user@example.com" },
        },
      },
      VerifyResetOtpRequest: {
        type: "object",
        required: ["email", "otp"],
        properties: {
          email: { type: "string", format: "email", example: "user@example.com" },
          otp: { type: "string", pattern: "^\\d{6}$", example: "123456" },
        },
      },
      ResetPasswordRequest: {
        type: "object",
        required: ["resetToken", "newPassword"],
        properties: {
          resetToken: { type: "string", minLength: 16 },
          newPassword: { type: "string", minLength: 8, maxLength: 128, example: "NewPassword123!" },
        },
      },
      RefreshTokenRequest: {
        type: "object",
        required: ["refreshToken"],
        properties: {
          refreshToken: { type: "string" },
        },
      },
      UpdateProfileRequest: {
        type: "object",
        properties: {
          name: { type: "string", minLength: 2, maxLength: 100, example: "Tushar Talan" },
          phone: { type: "string", pattern: "^\\+?[1-9]\\d{9,14}$", example: "+919876543210" },
          city: { type: "string", minLength: 2, maxLength: 100, example: "Noida" },
        },
      },
      TravellerOnboardingRequest: {
        type: "object",
        properties: {
          fullName: { type: "string", minLength: 2, maxLength: 100, example: "Tushar Talan" },
          phone: { type: "string", pattern: "^\\+?[1-9]\\d{9,14}$", example: "+919876543210" },
          city: { type: "string", minLength: 2, maxLength: 100, example: "Delhi" },
          emergencyContact: { type: "string", pattern: "^\\+?[1-9]\\d{9,14}$", example: "+919811122233" },
        },
      },
      VendorOnboardingRequest: {
        type: "object",
        required: ["businessName", "phone", "operatingCity", "services"],
        properties: {
          businessName: { type: "string", minLength: 2, maxLength: 120, example: "Himalayan Stays" },
          phone: { type: "string", pattern: "^\\+?[1-9]\\d{9,14}$", example: "+919876543210" },
          operatingCity: { type: "string", minLength: 2, maxLength: 100, example: "Manali" },
          services: {
            type: "array",
            minItems: 1,
            items: {
              type: "string",
              enum: ["ACCOMMODATION", "CAB", "BUS", "AGENCY"],
            },
          },
          accommodationType: { type: "string", minLength: 2, maxLength: 60, example: "Homestay" },
        },
      },
      SwitchRoleRequest: {
        type: "object",
        required: ["role"],
        properties: {
          role: { type: "string", enum: ["TRAVELLER", "VENDOR", "ADMIN"] },
        },
      },
    },
  },
  paths: {
    "/auth/register": {
      post: {
        tags: ["Auth"],
        summary: "Register a new user and send verification OTP",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/RegisterRequest" },
            },
          },
        },
        responses: {
          "201": { description: "User registered and OTP sent" },
          "400": { description: "Validation error", content: { "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } } } },
          "409": { description: "Email or username already exists" },
          "429": { description: "Rate limit exceeded" },
        },
      },
    },
    "/auth/verify-otp": {
      post: {
        tags: ["Auth"],
        summary: "Verify registration OTP and issue JWT tokens",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/VerifyOtpRequest" },
            },
          },
        },
        responses: {
          "200": { description: "Account verified and tokens issued" },
          "400": { description: "Invalid or expired OTP" },
          "429": { description: "Too many attempts" },
        },
      },
    },
    "/auth/resend-otp": {
      post: {
        tags: ["Auth"],
        summary: "Resend registration OTP (30s cooldown per email)",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/ResendOtpRequest" },
            },
          },
        },
        responses: {
          "200": { description: "OTP resent" },
          "429": { description: "Cooldown active" },
        },
      },
    },
    "/auth/login": {
      post: {
        tags: ["Auth"],
        summary: "Login with email, username, or identifier",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/LoginRequest" },
            },
          },
        },
        responses: {
          "200": { description: "Login successful and tokens issued" },
          "401": { description: "Invalid credentials" },
          "403": { description: "Email not verified" },
          "429": { description: "Rate limit exceeded" },
        },
      },
    },
    "/auth/google": {
      post: {
        tags: ["OAuth"],
        summary: "Sign in or register with Google ID token",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/GoogleAuthRequest" },
            },
          },
        },
        responses: {
          "200": { description: "Authenticated with Google" },
          "401": { description: "Invalid Google ID token" },
          "429": { description: "Rate limit exceeded" },
        },
      },
    },
    "/auth/forgot-password": {
      post: {
        tags: ["Password"],
        summary: "Send password reset OTP to email",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/ForgotPasswordRequest" },
            },
          },
        },
        responses: {
          "200": { description: "Reset OTP sent if account exists" },
          "429": { description: "Rate limit exceeded" },
        },
      },
    },
    "/auth/verify-reset-otp": {
      post: {
        tags: ["Password"],
        summary: "Verify password reset OTP and return short-lived resetToken",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/VerifyResetOtpRequest" },
            },
          },
        },
        responses: {
          "200": { description: "Reset token issued" },
          "400": { description: "Invalid or expired OTP" },
          "429": { description: "Rate limit exceeded" },
        },
      },
    },
    "/auth/reset-password": {
      post: {
        tags: ["Password"],
        summary: "Reset password using resetToken",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/ResetPasswordRequest" },
            },
          },
        },
        responses: {
          "200": { description: "Password reset successful" },
          "400": { description: "Invalid or expired reset token" },
          "429": { description: "Rate limit exceeded" },
        },
      },
    },
    "/auth/refresh": {
      post: {
        tags: ["Sessions"],
        summary: "Rotate refresh token and issue new access/refresh tokens",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/RefreshTokenRequest" },
            },
          },
        },
        responses: {
          "200": { description: "Tokens rotated" },
          "401": { description: "Invalid or reused refresh token" },
          "429": { description: "Rate limit exceeded" },
        },
      },
    },
    "/auth/logout": {
      post: {
        tags: ["Sessions"],
        summary: "Logout current session using refresh token",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/RefreshTokenRequest" },
            },
          },
        },
        responses: {
          "200": { description: "Logged out" },
          "401": { description: "Invalid refresh token" },
        },
      },
    },
    "/auth/logout-all": {
      post: {
        tags: ["Sessions"],
        summary: "Revoke all active sessions for current user",
        security: [{ bearerAuth: [] }],
        responses: {
          "200": { description: "All sessions revoked" },
          "401": { description: "Unauthorized" },
        },
      },
    },
    "/auth/sessions": {
      get: {
        tags: ["Sessions"],
        summary: "List active sessions for current user",
        security: [{ bearerAuth: [] }],
        responses: {
          "200": { description: "Active sessions list" },
          "401": { description: "Unauthorized" },
        },
      },
    },
    "/auth/sessions/{sessionId}": {
      delete: {
        tags: ["Sessions"],
        summary: "Revoke a specific session by ID",
        security: [{ bearerAuth: [] }],
        parameters: [
          {
            name: "sessionId",
            in: "path",
            required: true,
            schema: { type: "string", format: "uuid" },
          },
        ],
        responses: {
          "200": { description: "Session revoked" },
          "401": { description: "Unauthorized" },
          "404": { description: "Session not found" },
        },
      },
    },
    "/auth/me": {
      get: {
        tags: ["Onboarding"],
        summary: "Get current authenticated user and role profiles",
        security: [{ bearerAuth: [] }],
        responses: {
          "200": { description: "Current user details" },
          "401": { description: "Unauthorized" },
        },
      },
    },
    "/auth/profile": {
      patch: {
        tags: ["Onboarding"],
        summary: "Update optional user profile fields (name, phone, city)",
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/UpdateProfileRequest" },
            },
          },
        },
        responses: {
          "200": { description: "Profile updated" },
          "400": { description: "Validation error" },
          "401": { description: "Unauthorized" },
        },
      },
    },
    "/auth/onboarding/traveller": {
      post: {
        tags: ["Onboarding"],
        summary: "Complete traveller onboarding and refresh role tokens",
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/TravellerOnboardingRequest" },
            },
          },
        },
        responses: {
          "200": { description: "Traveller onboarding completed" },
          "400": { description: "Validation error" },
          "401": { description: "Unauthorized" },
        },
      },
    },
    "/auth/onboarding/vendor": {
      post: {
        tags: ["Onboarding"],
        summary: "Complete vendor onboarding and refresh role tokens",
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/VendorOnboardingRequest" },
            },
          },
        },
        responses: {
          "200": { description: "Vendor onboarding completed" },
          "400": { description: "Validation error" },
          "401": { description: "Unauthorized" },
        },
      },
    },
    "/auth/active-role": {
      patch: {
        tags: ["Onboarding"],
        summary: "Switch active role and issue updated JWT tokens",
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/SwitchRoleRequest" },
            },
          },
        },
        responses: {
          "200": { description: "Active role switched" },
          "400": { description: "Validation error" },
          "401": { description: "Unauthorized" },
          "403": { description: "Role not enabled for user" },
        },
      },
    },
  },
} as const;
