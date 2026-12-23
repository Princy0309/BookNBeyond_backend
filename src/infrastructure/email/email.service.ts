import nodemailer, { Transporter } from "nodemailer";
import { EmailJobType, OtpEmailJobData, SendEmailPayload } from "./email.types.js";

let transporter: Transporter | null = null;

function getTransporter(): Transporter | null {
  if (transporter) {
    return transporter;
  }

  const host = process.env.SMTP_HOST;
  const port = Number(process.env.SMTP_PORT || 587);
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;

  if (!host || !user || !pass) {
    return null;
  }

  transporter = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: { user, pass },
  });

  return transporter;
}

function buildOtpTemplate(data: OtpEmailJobData): SendEmailPayload {
  const copyByPurpose: Record<EmailJobType, { subject: string; actionText: string }> = {
    RESET_PASSWORD_OTP: {
      subject: "Password Reset OTP - Travel App",
      actionText: "reset your password",
    },
    VERIFY_OTP: {
      subject: "Verify Your Email - Travel App",
      actionText: "verify your email address",
    },
    PAYOUT_OTP: {
      subject: "Confirm Your Payout Details - Travel App",
      actionText: "confirm your payout account details",
    },
  };

  const { subject, actionText } = copyByPurpose[data.purpose];

  const text = `Your OTP to ${actionText} is ${data.otp}. It expires in ${data.expiresInMinutes} minutes.`;
  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 480px; margin: 0 auto;">
      <h2>${subject}</h2>
      <p>Use the following OTP to ${actionText}:</p>
      <div style="font-size: 28px; font-weight: bold; letter-spacing: 6px; padding: 12px 0;">
        ${data.otp}
      </div>
      <p>This code expires in ${data.expiresInMinutes} minutes. If you did not request this, please ignore this email.</p>
    </div>
  `;

  return { to: data.to, subject, html, text };
}

export async function sendEmail(payload: SendEmailPayload): Promise<void> {
  const client = getTransporter();
  if (!client) {
    if (process.env.NODE_ENV !== "test") {
      console.log(`[DEV EMAIL] To: ${payload.to} | Subject: ${payload.subject} | ${payload.text}`);
    }
    return;
  }

  await client.sendMail({
    from: process.env.EMAIL_FROM || process.env.SMTP_USER,
    to: payload.to,
    subject: payload.subject,
    text: payload.text,
    html: payload.html,
  });
}

export async function sendOtpEmail(
  to: string,
  otp: string,
  purpose: EmailJobType,
  expiresInMinutes = 10
): Promise<void> {
  const payload = buildOtpTemplate({ to, otp, purpose, expiresInMinutes });
  await sendEmail(payload);
}
