import { Worker, Job } from "bullmq";
import { logger } from "../../../config/logger.js";
import { createBullMqRedisConnection } from "../../../shared/redis/client.js";
import { HOLD_EXPIRY_QUEUE_NAME, HoldExpiryJobData } from "./hold-expiry.queue.js";
import { expireItineraryIfStillReserved } from "../services/itinerary.service.js";

let holdExpiryWorker: Worker<HoldExpiryJobData> | null = null;

export function startHoldExpiryWorker(): Worker<HoldExpiryJobData> | null {
    if (holdExpiryWorker) {
        return holdExpiryWorker;
    }

    const redisUrl = process.env.REDIS_URL;
    if (!redisUrl) {
        return null;
    }

    holdExpiryWorker = new Worker<HoldExpiryJobData>(
        HOLD_EXPIRY_QUEUE_NAME,
        async (job: Job<HoldExpiryJobData>) => {
            await expireItineraryIfStillReserved(job.data.itineraryId);
        },
        {
            connection: createBullMqRedisConnection(),
            concurrency: 5,
        }
    );

    holdExpiryWorker.on("completed", (job) => {
        logger.info({ jobId: job.id, itineraryId: job.data.itineraryId }, "Itinerary hold-expiry checked");
    });

    holdExpiryWorker.on("failed", (job, err) => {
        logger.error({ jobId: job?.id, itineraryId: job?.data.itineraryId, err }, "Itinerary hold-expiry job failed");
    });

    logger.info("Itinerary hold-expiry worker started");
    return holdExpiryWorker;
}

export async function stopHoldExpiryWorker(): Promise<void> {
    if (holdExpiryWorker) {
        await holdExpiryWorker.close();
        holdExpiryWorker = null;
    }
}
