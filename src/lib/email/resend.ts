import "server-only";
import { Resend } from "resend";

export interface SendEmailResult {
  ok: boolean;
  messageId?: string;
  error?: string;
}

export interface SendEmailParams {
  to: string;
  subject: string;
  html: string;
  text: string;
}

export type EmailSender = (params: SendEmailParams) => Promise<SendEmailResult>;

export async function sendEmailWithResend(
  params: SendEmailParams,
): Promise<SendEmailResult> {
  const apiKey = process.env.RESEND_API_KEY;
  const from =
    process.env.RESEND_FROM_EMAIL ?? "EduTrack <onboarding@resend.dev>";

  if (!apiKey) {
    return {
      ok: false,
      error: "RESEND_API_KEY is not configured on the server.",
    };
  }

  try {
    const resend = new Resend(apiKey);
    const { data, error } = await resend.emails.send({
      from,
      to: params.to,
      subject: params.subject,
      html: params.html,
      text: params.text,
    });

    if (error) {
      return {
        ok: false,
        error: error.message || "Email provider returned an error.",
      };
    }

    return {
      ok: true,
      messageId: data?.id,
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Unknown email delivery error.",
    };
  }
}
