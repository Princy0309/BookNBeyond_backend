import { describe, expect, it } from "vitest";
import request from "supertest";
import { createTestApp } from "../../helpers/test-app.js";

describe("Auth Swagger Docs (/api/v1/docs)", () => {
  const app = createTestApp();

  it("serves OpenAPI 3.0.3 JSON covering all 18 auth endpoints", async () => {
    const res = await request(app).get("/api/v1/docs/openapi.json");

    expect(res.status).toBe(200);
    expect(res.body.openapi).toBe("3.0.3");
    expect(res.body.components.securitySchemes.bearerAuth).toBeDefined();

    const expectedPaths = [
      "/auth/register",
      "/auth/verify-otp",
      "/auth/resend-otp",
      "/auth/login",
      "/auth/google",
      "/auth/forgot-password",
      "/auth/verify-reset-otp",
      "/auth/reset-password",
      "/auth/refresh",
      "/auth/logout",
      "/auth/logout-all",
      "/auth/sessions",
      "/auth/sessions/{sessionId}",
      "/auth/me",
      "/auth/profile",
      "/auth/onboarding/traveller",
      "/auth/onboarding/vendor",
      "/auth/active-role",
    ];

    for (const path of expectedPaths) {
      expect(res.body.paths[path]).toBeDefined();
    }
  });

  it("serves Swagger UI HTML at /api/v1/docs", async () => {
    const res = await request(app).get("/api/v1/docs");

    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toContain("text/html");
    expect(res.text).toContain("SwaggerUIBundle");
    expect(res.text).toContain("/api/v1/docs/openapi.json");
  });
});
