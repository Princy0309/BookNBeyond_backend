import { Queue } from "bullmq";
import { createBullMqRedisConnection } from "../../../shared/redis/client.js";

export const HOLD_EXPIRY_QUEUE_NAME = "itinerary-hold-expiry-queue";
export const HOLD_DURATION_MS = 10 * 60 * 1000;

export interface HoldExpiryJobData {
    itineraryId: string;
}

let holdExpiryQueue: Queue<HoldExpiryJobData> | null = null;

function getQueue(): Queue<HoldExpiryJobData> | null {
    if (holdExpiryQueue) {
        return holdExpiryQueue;
    }

    const redisUrl = process.env.REDIS_URL;
    if (!redisUrl || process.env.NODE_ENV === "test") {
        return null;
    }

    holdExpiryQueue = new Queue<HoldExpiryJobData>(HOLD_EXPIRY_QUEUE_NAME, {
        connection: createBullMqRedisConnection(),
        defaultJobOptions: {
            attempts: 3,
            backoff: { type: "exponential", delay: 2000 },
            removeOnComplete: true,
            removeOnFail: 100,
        },
    });

    return holdExpiryQueue;
}

export async function enqueueHoldExpiry(itineraryId: string): Promise<void> {
    const queue = getQueue();
    if (!queue) {
        return;
    }

    await queue.add(
        "expire",
        { itineraryId },
        { delay: HOLD_DURATION_MS }
    );
}

export async function closeHoldExpiryQueue(): Promise<void> {
    if (holdExpiryQueue) {
        await holdExpiryQueue.close();
        holdExpiryQueue = null;
    }
}