import nodemailer from "nodemailer";

function html(code: string, name: string) {
  // Built for maximum legibility in every mail client (incl. dark-mode apps):
  // light card + solid mid-tone code plate (readable with white OR black digits),
  // bgcolor attributes instead of rgba/gradients, color-scheme pinned to light,
  // and the code repeated once more as plain dark text on the white card.
  const safeName = name.replace(/[<>&]/g, "");
  return `<!doctype html><html lang="ru"><head><meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light">
  <title>Код подтверждения AURA</title></head>
  <body style="margin:0;padding:0;background-color:#e9e7fa;font-family:Inter,Segoe UI,Arial,sans-serif">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#e9e7fa" style="background-color:#e9e7fa">
    <tr><td align="center" style="padding:36px 12px">
      <table role="presentation" width="440" cellpadding="0" cellspacing="0" bgcolor="#ffffff" style="background-color:#ffffff;border:1px solid #ddd6fe;border-radius:24px">
        <tr><td style="padding:34px 36px 8px;font-size:13px;letter-spacing:6px;color:#d81b73;font-weight:700">AURA</td></tr>
        <tr><td style="padding:14px 36px 0;font-size:22px;font-weight:700;color:#17102b">Привет, ${safeName}!</td></tr>
        <tr><td style="padding:10px 36px 0;font-size:14px;line-height:1.6;color:#5b5470">Введите этот код, чтобы подтвердить почту и войти в плеер. Код действует 10 минут.</td></tr>
        <tr><td align="center" style="padding:26px 36px 6px">
          <table role="presentation" cellpadding="0" cellspacing="0"><tr>
            <td bgcolor="#d81b73" align="center" style="background-color:#d81b73;border-radius:14px;padding:18px 28px">
              <span style="font-size:34px;line-height:1;letter-spacing:10px;padding-left:10px;font-weight:800;color:#ffffff !important;-webkit-text-fill-color:#ffffff">${code}</span>
            </td></tr></table>
        </td></tr>
        <tr><td align="center" style="padding:8px 36px 0;font-size:17px;color:#17102b">Ваш код: <b style="letter-spacing:3px">${code}</b></td></tr>
        <tr><td style="padding:22px 36px 34px;font-size:12px;line-height:1.5;color:#8a84a3">Если это были не вы — просто проигнорируйте письмо.</td></tr>
      </table>
    </td></tr></table></body></html>`;
}

export const mailConfigured = () => Boolean(process.env.SMTP_HOST || process.env.RESEND_API_KEY);

/** Returns true when the email was really handed to a mail provider.
 *  Providers are tried in order SMTP -> Resend, so a broken SMTP config no longer
 *  blocks delivery when a working Resend key is also present (and vice versa).
 *  Delivery itself requires real credentials in the environment — see .env.example:
 *  without SMTP_HOST / RESEND_API_KEY no code can leave the server. */
export async function sendVerificationCode(email: string, name: string, code: string): Promise<boolean> {
  const from = process.env.MAIL_FROM || process.env.SMTP_USER || "AURA <onboarding@resend.dev>";
  const subject = `${code} — код подтверждения AURA`;
  const body = html(code, name);
  const text = `Ваш код AURA: ${code} (действует 10 минут)`;

  if (process.env.SMTP_HOST) {
    try {
      const port = Number(process.env.SMTP_PORT || 465);
      const transport = nodemailer.createTransport({
        host: process.env.SMTP_HOST,
        port,
        secure: port === 465,
        auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
        connectionTimeout: 10_000,
        greetingTimeout: 10_000,
        socketTimeout: 15_000,
      });
      await transport.sendMail({ from, to: email, subject, html: body, text });
      return true;
    } catch (e) {
      console.error("[mail] SMTP send failed, falling back to next provider", e);
    }
  }
  if (process.env.RESEND_API_KEY) {
    try {
      const r = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
        body: JSON.stringify({ from, to: [email], subject, html: body, text }),
        signal: AbortSignal.timeout(15_000),
      });
      if (r.ok) return true;
      console.error("[mail] Resend rejected the email", r.status, await r.text().catch(() => ""));
    } catch (e) {
      console.error("[mail] Resend send failed", e);
    }
    return false;
  }
  if (!process.env.SMTP_HOST) console.log(`[mail] SMTP/RESEND не настроены. Код для ${email}: ${code}`);
  return false;
}
