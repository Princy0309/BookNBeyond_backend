import { afterAll, describe, expect, it, vi } from "vitest";
import express from "express";
import request from "supertest";
import { randomUUID } from "node:crypto";
import { rateLimit, byEmail } from "../../../src/shared/middleware/rate-limit.middleware.js";
import { errorMiddleware } from "../../../src/shared/middleware/error.middleware.js";
import { requestIdMiddleware } from "../../../src/shared/middleware/request-id.middleware.js";
import { redis, closeRedisConnections } from "../../../src/shared/redis/client.js";

function buildTestApp(options: Parameters<typeof rateLimit>[0]) {
  const app = express();
  app.use(express.json());
  app.use(requestIdMiddleware);
  app.post("/test", rateLimit(options), (_req, res) => {
    res.status(200).json({ ok: true });
  });
  app.use(errorMiddleware);
  return app;
}

describe("rate limit middleware", () => {
  afterAll(async () => {
    await closeRedisConnections();
  });

  it("allows requests under the limit", async () => {
    const app = buildTestApp({ windowMs: 1000, max: 3, keyPrefix: `test:${randomUUID()}` });

    for (let i = 0; i < 3; i++) {
      const res = await request(app).post("/test").send({});
      expect(res.status).toBe(200);
    }
  });

  it("blocks requests over the limit with 429 and Retry-After", async () => {
    const app = buildTestApp({ windowMs: 1000, max: 2, keyPrefix: `test:${randomUUID()}` });

    await request(app).post("/test").send({});
    await request(app).post("/test").send({});

    const blocked = await request(app).post("/test").send({});
    expect(blocked.status).toBe(429);
    expect(blocked.headers["retry-after"]).toBeDefined();
    expect(Number(blocked.headers["retry-after"])).toBeGreaterThan(0);
  });

  it("tracks different emails independently when keyBy is byEmail", async () => {
    const app = buildTestApp({
      windowMs: 1000,
      max: 1,
      keyPrefix: `test:${randomUUID()}`,
      keyBy: byEmail,
    });

    const first = await request(app).post("/test").send({ email: "a@example.com" });
    expect(first.status).toBe(200);

    const sameEmailAgain = await request(app).post("/test").send({ email: "a@example.com" });
    expect(sameEmailAgain.status).toBe(429);

    const differentEmail = await request(app).post("/test").send({ email: "b@example.com" });
    expect(differentEmail.status).toBe(200);
  });

  it("allows requests again after the window passes", async () => {
    const app = buildTestApp({ windowMs: 300, max: 1, keyPrefix: `test:${randomUUID()}` });

    const first = await request(app).post("/test").send({});
    expect(first.status).toBe(200);

    const blocked = await request(app).post("/test").send({});
    expect(blocked.status).toBe(429);

    await new Promise((resolve) => setTimeout(resolve, 650));

    const afterWindow = await request(app).post("/test").send({});
    expect(afterWindow.status).toBe(200);
  });

  it("fails open (allows the request) when Redis errors and failClosed is not set", async () => {
    const spy = vi.spyOn(redis, "slidingRateLimit").mockRejectedValueOnce(new Error("boom"));
    const app = buildTestApp({ windowMs: 1000, max: 1, keyPrefix: `test:${randomUUID()}` });

    const res = await request(app).post("/test").send({});
    expect(res.status).toBe(200);

    spy.mockRestore();
  });

  it("fails closed with 503 when Redis errors and failClosed is true", async () => {
    const spy = vi.spyOn(redis, "slidingRateLimit").mockRejectedValueOnce(new Error("boom"));
    const app = buildTestApp({
      windowMs: 1000,
      max: 1,
      keyPrefix: `test:${randomUUID()}`,
      failClosed: true,
    });

    const res = await request(app).post("/test").send({});
    expect(res.status).toBe(503);

    spy.mockRestore();
  });
});