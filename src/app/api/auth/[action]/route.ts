import { NextRequest } from "next/server";
import { and, desc, eq } from "drizzle-orm";
import { db, ensureSchema } from "@/db";
import { emailCodes, users } from "@/db/schema";
import {
  createSession,
  destroySession,
  generateCode,
  hashCode,
  hashPassword,
  verifyPassword,
} from "@/lib/auth";
import { mailConfigured, sendVerificationCode } from "@/lib/mail";

export const dynamic = "force-dynamic";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const err = (message: string, status = 400) => Response.json({ ok: false, error: message }, { status });

class MailError extends Error {}

async function issueCode(email: string, name: string) {
  const isProd = process.env.NODE_ENV === "production";
  if (isProd && !mailConfigured()) throw new MailError("Отправка почты не настроена на сервере (SMTP_HOST или RESEND_API_KEY)");
  const code = generateCode();
  await db.delete(emailCodes).where(eq(emailCodes.email, email));
  await db.insert(emailCodes).values({
    email,
    codeHash: hashCode(email, code),
    expiresAt: new Date(Date.now() + 10 * 60_000),
  });
  const delivered = await sendVerificationCode(email, name, code);
  if (!delivered && mailConfigured()) throw new MailError("Не удалось отправить письмо — проверьте адрес и попробуйте ещё раз");
  // Local development only: no mail provider → show the code on screen so the flow can still be tested.
  const demo = !delivered && !isProd;
  return { delivered, ...(demo ? { devCode: code } : {}) };
}

export async function POST(req: NextRequest, ctx: { params: Promise<{ action: string }> }) {
  try {
    await ensureSchema();
    return await handle(req, ctx);
  } catch (e) {
    if (e instanceof MailError) return err(e.message, 502);
    console.error("[auth]", e);
    return err("Сервер временно недоступен, попробуйте ещё раз", 500);
  }
}

/** Validates a 6-digit emailed code. Returns an error message(+status) or null when the code is good. */
async function checkCode(email: string, codeRaw: string): Promise<{ message: string; status: number } | null> {
  const code = codeRaw.replace(/\D/g, "");
  if (code.length !== 6) return { message: "Введите 6-значный код", status: 400 };
  const [row] = await db.select().from(emailCodes).where(eq(emailCodes.email, email)).orderBy(desc(emailCodes.createdAt)).limit(1);
  if (!row || row.expiresAt < new Date()) return { message: "Код истёк — запросите новый", status: 410 };
  if (row.attempts >= 5) return { message: "Слишком много попыток — запросите новый код", status: 429 };
  if (row.codeHash !== hashCode(email, code)) {
    await db.update(emailCodes).set({ attempts: row.attempts + 1 }).where(eq(emailCodes.id, row.id));
    return { message: "Неверный код", status: 400 };
  }
  return null;
}

async function handle(req: NextRequest, ctx: { params: Promise<{ action: string }> }) {
  const { action } = await ctx.params;
  let body: Record<string, string> = {};
  try {
    body = await req.json();
  } catch {}
  const email = String(body.email ?? "").trim().toLowerCase();

  if (action === "logout") {
    await destroySession();
    return Response.json({ ok: true });
  }

  if (!EMAIL_RE.test(email)) return err("Введите корректную почту");

  if (action === "register") {
    const name = String(body.name ?? "").trim().slice(0, 40) || email.split("@")[0];
    const password = String(body.password ?? "");
    if (password.length < 6) return err("Пароль — минимум 6 символов");
    const [existing] = await db.select().from(users).where(eq(users.email, email)).limit(1);
    if (existing?.verified) return err("Эта почта уже зарегистрирована — войдите", 409);
    if (existing) {
      await db.update(users).set({ name, passwordHash: hashPassword(password) }).where(eq(users.id, existing.id));
    } else {
      await db.insert(users).values({ email, name, passwordHash: hashPassword(password) });
    }
    const info = await issueCode(email, name);
    return Response.json({ ok: true, needsVerify: true, email, ...info });
  }

  if (action === "login") {
    const password = String(body.password ?? "");
    const [u] = await db.select().from(users).where(eq(users.email, email)).limit(1);
    if (!u || !verifyPassword(password, u.passwordHash)) return err("Неверная почта или пароль", 401);
    if (!u.verified) {
      const info = await issueCode(email, u.name);
      return Response.json({ ok: true, needsVerify: true, email, ...info });
    }
    await createSession(u.id);
    return Response.json({ ok: true, user: { id: u.id, email: u.email, name: u.name } });
  }

  if (action === "forgot") {
    // password recovery: email a code, then POST it to "reset" together with the new password
    const [u] = await db.select().from(users).where(eq(users.email, email)).limit(1);
    if (!u) return err("Аккаунт с такой почтой не найден", 404);
    const [last] = await db.select().from(emailCodes).where(eq(emailCodes.email, email)).orderBy(desc(emailCodes.createdAt)).limit(1);
    if (last && Date.now() - last.createdAt.getTime() < 30_000) return err("Подождите 30 секунд перед повторной отправкой", 429);
    const info = await issueCode(email, u.name);
    return Response.json({ ok: true, needsVerify: true, email, ...info });
  }

  if (action === "reset") {
    const password = String(body.password ?? "");
    if (password.length < 6) return err("Пароль — минимум 6 символов");
    const bad = await checkCode(email, String(body.code ?? ""));
    if (bad) return err(bad.message, bad.status);
    const [u] = await db
      .update(users)
      .set({ passwordHash: hashPassword(password), verified: true })
      .where(eq(users.email, email))
      .returning();
    if (!u) return err("Аккаунт не найден", 404);
    await db.delete(emailCodes).where(and(eq(emailCodes.email, email)));
    await createSession(u.id);
    return Response.json({ ok: true, user: { id: u.id, email: u.email, name: u.name } });
  }

  if (action === "resend") {
    const [u] = await db.select().from(users).where(eq(users.email, email)).limit(1);
    if (!u || u.verified) return err("Аккаунт не найден или уже подтверждён", 404);
    const [last] = await db.select().from(emailCodes).where(eq(emailCodes.email, email)).orderBy(desc(emailCodes.createdAt)).limit(1);
    if (last && Date.now() - last.createdAt.getTime() < 30_000) return err("Подождите 30 секунд перед повторной отправкой", 429);
    const info = await issueCode(email, u.name);
    return Response.json({ ok: true, ...info });
  }

  if (action === "verify") {
    const bad = await checkCode(email, String(body.code ?? ""));
    if (bad) return err(bad.message, bad.status);
    const [u] = await db.update(users).set({ verified: true }).where(eq(users.email, email)).returning();
    if (!u) return err("Аккаунт не найден", 404);
    await db.delete(emailCodes).where(and(eq(emailCodes.email, email)));
    await createSession(u.id);
    return Response.json({ ok: true, user: { id: u.id, email: u.email, name: u.name } });
  }

  return err("Unknown action", 404);
}
