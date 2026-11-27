import { Resend } from "resend";
import { env } from "../../env";

export interface EmailMessage {
  to: string;
  subject: string;
  html: string;
  text: string;
}

const resend = env.RESEND_API_KEY ? new Resend(env.RESEND_API_KEY) : null;

if (!resend) {
  console.warn("[email] RESEND_API_KEY is not set: emails will be printed to the console instead of sent.");
}

export async function sendEmail(message: EmailMessage): Promise<void> {
  if (!resend) {
    console.info(
      `\n──── email (not sent) ────\nTo:      ${message.to}\nSubject: ${message.subject}\n\n${message.text}\n──────────────────────────\n`,
    );
    return;
  }

  const { error } = await resend.emails.send({
    from: env.EMAIL_FROM,
    to: message.to,
    subject: message.subject,
    html: message.html,
    text: message.text,
  });

  if (error) {
    console.error("[email] Resend failed", { to: message.to, subject: message.subject, error });
    throw new Error(`Failed to send email: ${error.message}`);
  }
}

/**
 * Send without blocking the auth response. Awaiting the send would make
 * response times differ depending on whether an account exists, which leaks
 * account existence (timing attack) on sign-up and password reset.
 */
export function sendEmailInBackground(message: EmailMessage): void {
  sendEmail(message).catch((err) => console.error("[email] background send failed", err));
}
