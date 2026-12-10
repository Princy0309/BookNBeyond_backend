import { Worker, Job } from "bullmq";
import { EMAIL_QUEUE_NAME } from "./email.queue";
import { sendOtpEmail } from "./email.service";
import { OtpEmailJobData } from "./email.types";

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
      connection: { url: redisUrl },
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
