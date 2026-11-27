import type { EmailMessage } from "./send";

const APP_NAME = "PlanitApp";

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

interface LayoutInput {
  to: string;
  subject: string;
  heading: string;
  /** Plain-text paragraphs; escaped before rendering. */
  paragraphs: string[];
  action?: { label: string; url: string };
  footnote?: string;
}

function render({ to, subject, heading, paragraphs, action, footnote }: LayoutInput): EmailMessage {
  const body = paragraphs
    .map((p) => `<p style="margin:0 0 16px;font-size:15px;line-height:24px;color:#3f3f46">${escapeHtml(p)}</p>`)
    .join("");

  const button = action
    ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:8px 0 24px"><tr><td style="border-radius:8px;background:#18181b">
         <a href="${escapeHtml(action.url)}" style="display:inline-block;padding:12px 20px;font-size:15px;font-weight:600;color:#ffffff;text-decoration:none">${escapeHtml(action.label)}</a>
       </td></tr></table>
       <p style="margin:0 0 16px;font-size:13px;line-height:20px;color:#71717a">Or paste this link into your browser:<br><a href="${escapeHtml(action.url)}" style="color:#52525b;word-break:break-all">${escapeHtml(action.url)}</a></p>`
    : "";

  const note = footnote
    ? `<p style="margin:24px 0 0;padding-top:16px;border-top:1px solid #e4e4e7;font-size:13px;line-height:20px;color:#71717a">${escapeHtml(footnote)}</p>`
    : "";

  const html = `<!doctype html>
<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(subject)}</title></head>
<body style="margin:0;padding:0;background:#f4f4f5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="padding:32px 16px"><tr><td align="center">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:#ffffff;border-radius:12px;padding:32px">
      <tr><td>
        <p style="margin:0 0 24px;font-size:16px;font-weight:700;color:#18181b">${APP_NAME}</p>
        <h1 style="margin:0 0 16px;font-size:20px;line-height:28px;color:#18181b">${escapeHtml(heading)}</h1>
        ${body}${button}${note}
      </td></tr>
    </table>
  </td></tr></table>
</body></html>`;

  const text = [heading, "", ...paragraphs.flatMap((p) => [p, ""]), ...(action ? [`${action.label}: ${action.url}`, ""] : []), ...(footnote ? [footnote] : [])]
    .join("\n")
    .trim();

  return { to, subject, html, text };
}

const IGNORE = "If you didn't request this, you can safely ignore this email.";

export const emails = {
  verifyEmail: (p: { to: string; name: string; url: string }) =>
    render({
      to: p.to,
      subject: `Verify your email for ${APP_NAME}`,
      heading: "Confirm your email address",
      paragraphs: [`Hi ${p.name},`, `Click the button below to verify your email address. The link expires in 1 hour.`],
      action: { label: "Verify email", url: p.url },
      footnote: IGNORE,
    }),

  resetPassword: (p: { to: string; name: string; url: string }) =>
    render({
      to: p.to,
      subject: `Reset your ${APP_NAME} password`,
      heading: "Reset your password",
      paragraphs: [`Hi ${p.name},`, "We received a request to reset your password. The link expires in 1 hour."],
      action: { label: "Reset password", url: p.url },
      footnote: IGNORE,
    }),

  passwordChanged: (p: { to: string; name: string; supportUrl: string }) =>
    render({
      to: p.to,
      subject: `Your ${APP_NAME} password was changed`,
      heading: "Your password was changed",
      paragraphs: [
        `Hi ${p.name},`,
        "The password for your account was just reset, and you've been signed out on all devices.",
        "If this wasn't you, reset your password immediately.",
      ],
      action: { label: "Reset password", url: p.supportUrl },
    }),

  changeEmailConfirmation: (p: { to: string; name: string; newEmail: string; url: string }) =>
    render({
      to: p.to,
      subject: `Confirm your new email address for ${APP_NAME}`,
      heading: "Approve email change",
      paragraphs: [
        `Hi ${p.name},`,
        `Someone asked to change the email on your account to ${p.newEmail}. Approve the change to continue. We'll then send a verification link to the new address.`,
      ],
      action: { label: "Approve change", url: p.url },
      footnote: "If you didn't request this, ignore this email and consider changing your password.",
    }),

  existingAccountSignUp: (p: { to: string; name: string; loginUrl: string; resetUrl: string }) =>
    render({
      to: p.to,
      subject: `Sign-up attempt on your ${APP_NAME} account`,
      heading: "You already have an account",
      paragraphs: [
        `Hi ${p.name},`,
        "Someone tried to create a new account with this email address. You already have an account, so no new one was created.",
        `Sign in here: ${p.loginUrl}`,
        `Forgot your password? Reset it here: ${p.resetUrl}`,
      ],
      footnote: "If this wasn't you, no action is needed.",
    }),

  deleteAccount: (p: { to: string; name: string; url: string }) =>
    render({
      to: p.to,
      subject: `Confirm ${APP_NAME} account deletion`,
      heading: "Delete your account?",
      paragraphs: [
        `Hi ${p.name},`,
        "Click the button below to permanently delete your account. This can't be undone. The link expires in 24 hours.",
      ],
      action: { label: "Delete my account", url: p.url },
      footnote: "If you didn't request this, ignore this email and consider changing your password.",
    }),

  organizationInvitation: (p: { to: string; inviterName: string; organizationName: string; role: string; url: string }) =>
    render({
      to: p.to,
      subject: `${p.inviterName} invited you to ${p.organizationName} on ${APP_NAME}`,
      heading: `Join ${p.organizationName}`,
      paragraphs: [`${p.inviterName} invited you to join ${p.organizationName} as ${p.role === "admin" ? "an admin" : "a member"}.`],
      action: { label: "Accept invitation", url: p.url },
      footnote: "The invitation expires in 48 hours. If you weren't expecting it, you can ignore this email.",
    }),
};
