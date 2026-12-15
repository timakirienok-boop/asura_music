import nodemailer from "nodemailer";

function html(code: string, name: string) {
  return `<!doctype html><html><body style="margin:0;background:#07060d;font-family:Inter,Segoe UI,Arial,sans-serif;color:#fff">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#07060d;padding:40px 0"><tr><td align="center">
    <table width="440" cellpadding="0" cellspacing="0" style="background:linear-gradient(145deg,#1b1030,#0d0a18);border:1px solid #2c2150;border-radius:24px;padding:36px">
      <tr><td style="font-size:13px;letter-spacing:6px;color:#ff5fa2;font-weight:700">AURA</td></tr>
      <tr><td style="padding-top:18px;font-size:22px;font-weight:700">Привет, ${name.replace(/[<>&]/g, "")}!</td></tr>
      <tr><td style="padding-top:10px;font-size:14px;line-height:1.6;color:#b9b0d6">Введите этот код, чтобы подтвердить почту и войти в плеер. Код действует 10 минут.</td></tr>
      <tr><td align="center" style="padding:28px 0"><div style="display:inline-block;padding:16px 28px;border-radius:16px;background:rgba(255,95,162,.12);border:1px solid rgba(255,95,162,.5);font-size:36px;letter-spacing:12px;font-weight:800;color:#fff">${code}</div></td></tr>
      <tr><td style="font-size:12px;color:#7d7499">Если это были не вы — просто проигнорируйте письмо.</td></tr>
    </table></td></tr></table></body></html>`;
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
