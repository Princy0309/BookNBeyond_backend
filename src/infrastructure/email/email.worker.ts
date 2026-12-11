import { Worker, Job } from "bullmq";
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

  return emailWorker;
}

export async function stopEmailWorker(): Promise<void> {
  if (emailWorker) {
    await emailWorker.close();
    emailWorker = null;
  }
}
