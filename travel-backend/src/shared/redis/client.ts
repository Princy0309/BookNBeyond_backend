import { Redis } from 'ioredis';
import {env} from "../../config/env.js";
import { logger } from "../../config/logger.js";

export const redis = new Redis(env.REDIS_URL, {
    maxRetriesPerRequest: null,
})

redis.on("connect", () => {
    logger.info("Redis client connected");
});

redis.on("error", (err) => {
    logger.error({ err }, "Redis client error");
});