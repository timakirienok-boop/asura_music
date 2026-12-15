import { NextRequest } from "next/server";

export const dynamic = "force-dynamic";

const ALLOWED = [/\.ytimg\.com$/, /\.ggpht\.com$/, /\.googleusercontent\.com$/, /\.dzcdn\.net$/, /\.scdn\.co$/, /\.sndcdn\.com$/, /\.mzstatic\.com$/];

/** Same-origin image proxy so the browser may read cover pixels (canvas) to derive the accent colour. */
export async function GET(req: NextRequest) {
  const u = req.nextUrl.searchParams.get("u") || "";
  let url: URL;
  try {
    url = new URL(u);
  } catch {
    return new Response("bad url", { status: 400 });
  }
  if (url.protocol !== "https:" || !ALLOWED.some((r) => r.test(url.hostname))) return new Response("host not allowed", { status: 403 });
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(6000) });
    if (!r.ok || !r.headers.get("content-type")?.startsWith("image/")) return new Response("upstream", { status: 502 });
    return new Response(await r.arrayBuffer(), {
      headers: { "Content-Type": r.headers.get("content-type")!, "Cache-Control": "public, max-age=604800, immutable" },
    });
  } catch {
    return new Response("fetch failed", { status: 502 });
  }
}
