import path from "node:path";
import { fileURLToPath } from "node:url";
import { Worker, Job } from "bullmq";
import { logger } from "../../config/logger.js";
import { createBullMqRedisConnection } from "../../shared/redis/client.js";
import { EMAIL_QUEUE_NAME } from "./email.queue.js";
import { sendOtpEmail } from "./email.service.js";
import { OtpEmailJobData } from "./email.types.js";

let emailWorker: Worker<OtpEmailJobData> | null = null;

export function startEmailWorker(): Worker<OtpEmailJobData> | null {
  if (emailWorker) {
    return emailWorker;
  }

  const redisUrl = process.env.REDIS_URL;
  if (!redisUrl) {
    return null;
  }

  emailWorker = new Worker<OtpEmailJobData>(
    EMAIL_QUEUE_NAME,
    async (job: Job<OtpEmailJobData>) => {
      const { to, otp, purpose, expiresInMinutes } = job.data;
      await sendOtpEmail(to, otp, purpose, expiresInMinutes);
    },
    {
      connection: createBullMqRedisConnection(),
      concurrency: 5,
    }
  );

  emailWorker.on("completed", (job) => {
    logger.info({ jobId: job.id, to: job.data.to, purpose: job.data.purpose }, "OTP email sent");
  });

  emailWorker.on("failed", (job, err) => {
    logger.error({ jobId: job?.id, to: job?.data.to, err }, "OTP email job failed");
  });

  logger.info("Email worker started");
  return emailWorker;
}

export async function stopEmailWorker(): Promise<void> {
  if (emailWorker) {
    await emailWorker.close();
    emailWorker = null;
  }
}

const isEntryPoint =
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isEntryPoint) {
  startEmailWorker();

  const shutdown = async () => {
    await stopEmailWorker();
    process.exit(0);
  };

  process.on("SIGTERM", shutdown);
  process.on("SIGINT", shutdown);
}
