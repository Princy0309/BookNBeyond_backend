export type EmailJobType = "VERIFY_OTP" | "RESET_PASSWORD_OTP" | "PAYOUT_OTP";

export interface SendEmailPayload {
  to: string;
  subject: string;
  html: string;
  text: string;
}

export interface OtpEmailJobData {
  to: string;
  otp: string;
  purpose: EmailJobType;
  expiresInMinutes: number;
}
