import { db, ensureSchema } from "@/db";
import { mailConfigured } from "@/lib/mail";
import { sql } from "drizzle-orm";

export const dynamic = "force-dynamic";

/** Visit /api/health on the deployed site to see *why* the catalog/auth might be failing.
 *  mail:false means verification codes cannot be sent — set SMTP_* or RESEND_API_KEY (see .env.example). */
export async function GET() {
  const mail = mailConfigured();
  try {
    await ensureSchema();
    await db.execute(sql`select 1`);
    return Response.json({ ok: true, mail });
  } catch (e) {
    return Response.json({ ok: false, mail, error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}
