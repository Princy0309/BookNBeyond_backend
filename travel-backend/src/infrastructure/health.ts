import {Router} from "express";
import { prisma } from "../shared/database/prisma.js";
import { redis } from "../shared/redis/client.js";
import { logger } from "../config/logger.js";

export const healthRouter = Router();

healthRouter.get("/health", (_req, res) => {
  res.status(200).json({ status: "ok" });
});

healthRouter.get("/ready", async (_req, res) => {
    try{
        await prisma.$queryRaw`SELECT 1`;
        await redis.ping();
        res.status(200).json({ status: "ready" });  
    } catch (err) {
        logger.error({ err }, "Health check failed");
        res.status(503).json({ status: "not ready" });
    }

});