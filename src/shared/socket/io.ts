import type { Server as HttpServer } from "node:http";
import { Server } from "socket.io";
import { isDevelopment } from "../../config/env.js";
import { logger } from "../../config/logger.js";
import { verifyAccessToken } from "../../modules/auth/services/token.service.js";
import type { Redis } from "ioredis";
import { redis } from "../redis/client.js";

const LISTING_AVAILABILITY_CHANNEL = "socket:listing-availability";
let ioInstance: Server | null = null;
let availabilitySubscriber: Redis | null = null;

function extractSocketToken(
  authToken: unknown,
  authHeader: string | undefined
): string | null {
  if (typeof authToken === "string" && authToken.trim().length > 0) {
    return authToken.trim();
  }
  if (typeof authHeader === "string") {
    const match = /^Bearer\s+(.+)$/i.exec(authHeader);
    if (match?.[1]) {
      return match[1].trim();
    }
  }
  return null;
}

export function initSocketServer(httpServer: HttpServer): Server {
  const io = new Server(httpServer, {
    cors: {
      origin: isDevelopment,
    },
  });

  io.use(async (socket, next) => {
    try {
      const token = extractSocketToken(
        socket.handshake.auth?.token,
        socket.handshake.headers.authorization
      );
      if (!token) {
        next(new Error("UNAUTHORIZED"));
        return;
      }
      const user = await verifyAccessToken(token);
      socket.data.user = user;
      next();
    } catch {
      next(new Error("UNAUTHORIZED"));
    }
  });

  io.on("connection", (socket) => {
    socket.on("tracking:join", (payload: { trackingId?: unknown }) => {
      if (payload && typeof payload.trackingId === "string" && payload.trackingId.length > 0) {
        void socket.join(`tracking:${payload.trackingId}`);
      }
    });

    socket.on("tracking:leave", (payload: { trackingId?: unknown }) => {
      if (payload && typeof payload.trackingId === "string" && payload.trackingId.length > 0) {
        void socket.leave(`tracking:${payload.trackingId}`);
      }
    });

    socket.on("listing:join", (payload: { listingId?: unknown }) => {
      if (payload && typeof payload.listingId === "string" && payload.listingId.length > 0) {
        void socket.join(`listing:${payload.listingId}`);
      }
    });

    socket.on("listing:leave", (payload: { listingId?: unknown }) => {
      if (payload && typeof payload.listingId === "string" && payload.listingId.length > 0) {
        void socket.leave(`listing:${payload.listingId}`);
      }
    });
  });

  if (process.env.NODE_ENV !== "test") {
    const subscriber = redis.duplicate();
    subscriber.on("error", (err) => {
      logger.error({ err }, "Socket Redis subscriber error");
    });
    subscriber.on("message", (_channel, rawMessage) => {
      try {
        const parsed = JSON.parse(rawMessage) as { listingId?: string; payload?: unknown };
        if (parsed.listingId && ioInstance) {
          ioInstance.to(`listing:${parsed.listingId}`).emit("listing:availability", parsed.payload);
        }
      } catch (err) {
        logger.warn({ err }, "Invalid availability pub/sub message");
      }
    });
    void subscriber.subscribe(LISTING_AVAILABILITY_CHANNEL).catch((err) => {
      logger.error({ err }, "Failed to subscribe to listing availability channel");
    });
    availabilitySubscriber = subscriber;
  }

  ioInstance = io;
  logger.info("Socket.IO server initialized");
  return io;
}

export function getSocketServer(): Server | null {
  return ioInstance;
}

export async function closeSocketServer(): Promise<void> {
  if (availabilitySubscriber) {
    await availabilitySubscriber.quit().catch(() => {});
    availabilitySubscriber = null;
  }
  if (!ioInstance) {
    return;
  }
  await ioInstance.close();
  ioInstance = null;
}

export function emitTrackingEvent(
  trackingId: string,
  event: "tracking:location" | "tracking:milestone" | "tracking:completed",
  payload: unknown
): void {
  if (!ioInstance) {
    return;
  }
  ioInstance.to(`tracking:${trackingId}`).emit(event, payload);
}

export function emitListingAvailabilityChanged(
  listingId: string,
  payload: unknown
): void {
  if (ioInstance) {
    ioInstance.to(`listing:${listingId}`).emit("listing:availability", payload);
    return;
  }

  if (process.env.NODE_ENV !== "test") {
    void redis
      .publish(LISTING_AVAILABILITY_CHANNEL, JSON.stringify({ listingId, payload }))
      .catch((err) => {
        logger.warn({ err }, "Failed to publish listing availability event");
      });
  }
}