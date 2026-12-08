import { roleLabel } from "@planit/shared";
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
       <p style="margin:0 0 16px;font-size:13px;line-height:20px;color:#71717a">Vagy másold be ezt a linket a böngésződbe:<br><a href="${escapeHtml(action.url)}" style="color:#52525b;word-break:break-all">${escapeHtml(action.url)}</a></p>`
    : "";

  const note = footnote
    ? `<p style="margin:24px 0 0;padding-top:16px;border-top:1px solid #e4e4e7;font-size:13px;line-height:20px;color:#71717a">${escapeHtml(footnote)}</p>`
    : "";

  const html = `<!doctype html>
<html lang="hu"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(subject)}</title></head>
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

const IGNORE = "Ha nem te kérted, nyugodtan hagyd figyelmen kívül ezt az e-mailt.";

export const emails = {
  verifyEmail: (p: { to: string; name: string; url: string }) =>
    render({
      to: p.to,
      subject: `${APP_NAME}: erősítsd meg az e-mail-címed`,
      heading: "Erősítsd meg az e-mail-címed",
      paragraphs: [`Szia, ${p.name}!`, "Kattints az alábbi gombra az e-mail-címed megerősítéséhez. A link 1 óráig érvényes."],
      action: { label: "E-mail-cím megerősítése", url: p.url },
      footnote: IGNORE,
    }),

  resetPassword: (p: { to: string; name: string; url: string }) =>
    render({
      to: p.to,
      subject: `${APP_NAME}: új jelszó beállítása`,
      heading: "Új jelszó beállítása",
      paragraphs: [`Szia, ${p.name}!`, "Új jelszót kértek a fiókodhoz. A link 1 óráig érvényes."],
      action: { label: "Új jelszó beállítása", url: p.url },
      footnote: IGNORE,
    }),

  passwordChanged: (p: { to: string; name: string; supportUrl: string }) =>
    render({
      to: p.to,
      subject: `${APP_NAME}: megváltozott a jelszavad`,
      heading: "Megváltozott a jelszavad",
      paragraphs: [
        `Szia, ${p.name}!`,
        "A fiókod jelszava az imént megváltozott, és minden eszközön kijelentkeztettünk.",
        "Ha nem te voltál, azonnal állíts be új jelszót.",
      ],
      action: { label: "Új jelszó beállítása", url: p.supportUrl },
    }),

  changeEmailConfirmation: (p: { to: string; name: string; newEmail: string; url: string }) =>
    render({
      to: p.to,
      subject: `${APP_NAME}: hagyd jóvá az új e-mail-címed`,
      heading: "E-mail-cím módosításának jóváhagyása",
      paragraphs: [
        `Szia, ${p.name}!`,
        `Valaki módosítani szeretné a fiókod e-mail-címét. Az új cím: ${p.newEmail}. A folytatáshoz hagyd jóvá a módosítást, ezután megerősítő linket küldünk az új címre.`,
      ],
      action: { label: "Módosítás jóváhagyása", url: p.url },
      footnote: "Ha nem te kérted, hagyd figyelmen kívül ezt az e-mailt, és érdemes jelszót cserélned.",
    }),

  existingAccountSignUp: (p: { to: string; name: string; loginUrl: string; resetUrl: string }) =>
    render({
      to: p.to,
      subject: `${APP_NAME}: regisztrációs kísérlet az e-mail-címeddel`,
      heading: "Már van fiókod",
      paragraphs: [
        `Szia, ${p.name}!`,
        "Valaki új fiókot próbált létrehozni ezzel az e-mail-címmel. Mivel már van fiókod, nem jött létre új.",
        `Itt jelentkezhetsz be: ${p.loginUrl}`,
        `Elfelejtetted a jelszavad? Itt állíthatsz be újat: ${p.resetUrl}`,
      ],
      footnote: "Ha nem te voltál, nincs teendőd.",
    }),

  deleteAccount: (p: { to: string; name: string; url: string }) =>
    render({
      to: p.to,
      subject: `${APP_NAME}: erősítsd meg a fiókod törlését`,
      heading: "Törlöd a fiókodat?",
      paragraphs: [
        `Szia, ${p.name}!`,
        "Az alábbi gombra kattintva véglegesen törlöd a fiókodat. Ez nem vonható vissza. A link 24 óráig érvényes.",
      ],
      action: { label: "Fiókom törlése", url: p.url },
      footnote: "Ha nem te kérted, hagyd figyelmen kívül ezt az e-mailt, és érdemes jelszót cserélned.",
    }),

  organizationInvitation: (p: { to: string; inviterName: string; organizationName: string; role: string; url: string }) =>
    render({
      to: p.to,
      subject: `${p.inviterName} meghívott ide: ${p.organizationName} (${APP_NAME})`,
      heading: `Meghívó: ${p.organizationName}`,
      // No period right after the name: many end in one ("Kft.", "Bt.").
      paragraphs: [`${p.inviterName} meghívott ide: ${p.organizationName} (szerepkör: ${roleLabel(p.role)}).`],
      action: { label: "Meghívó megnyitása", url: p.url },
      footnote: "A meghívó 48 óráig érvényes. Ha nem számítottál rá, hagyd figyelmen kívül ezt az e-mailt.",
    }),
};
