import { Queue } from "bullmq";
import { createBullMqRedisConnection } from "../../shared/redis/client.js";
import { OtpEmailJobData } from "./email.types.js";
import { sendOtpEmail } from "./email.service.js";

export const EMAIL_QUEUE_NAME = "auth-email-queue";

let emailQueue: Queue<OtpEmailJobData> | null = null;

function getQueue(): Queue<OtpEmailJobData> | null {
  if (emailQueue) {
    return emailQueue;
  }

  const redisUrl = process.env.REDIS_URL;
  if (!redisUrl || process.env.NODE_ENV === "test") {
    return null;
  }

  emailQueue = new Queue<OtpEmailJobData>(EMAIL_QUEUE_NAME, {
    connection: createBullMqRedisConnection(),
    defaultJobOptions: {
      attempts: 3,
      backoff: { type: "exponential", delay: 2000 },
      removeOnComplete: true,
      removeOnFail: 100,
    },
  });

  return emailQueue;
}

export async function enqueueOtpEmail(data: OtpEmailJobData): Promise<void> {
  const queue = getQueue();
  if (!queue) {
    await sendOtpEmail(data.to, data.otp, data.purpose, data.expiresInMinutes);
    return;
  }

  await queue.add(data.purpose, data);
}

export async function closeEmailQueue(): Promise<void> {
  if (emailQueue) {
    await emailQueue.close();
    emailQueue = null;
  }
}
