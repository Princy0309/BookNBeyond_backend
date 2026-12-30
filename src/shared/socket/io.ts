import type { Server as HttpServer } from "node:http";
import { Server } from "socket.io";
import { isDevelopment } from "../../config/env.js";
import { logger } from "../../config/logger.js";
import { verifyAccessToken } from "../../modules/auth/services/token.service.js";

let ioInstance: Server | null = null;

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

  ioInstance = io;
  logger.info("Socket.IO server initialized");
  return io;
}

export function getSocketServer(): Server | null {
  return ioInstance;
}

export async function closeSocketServer(): Promise<void> {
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
  if (!ioInstance) {
    return;
  }
  ioInstance.to(`listing:${listingId}`).emit("listing:availability", payload);
}