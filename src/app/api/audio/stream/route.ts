import type { NextRequest } from "next/server";
import { proxyAudio } from "@/lib/audioProxy";
import { scStreamUrl, scStreams } from "@/lib/soundcloud";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

async function handle(req: NextRequest) {
  const trackId = Number(req.nextUrl.searchParams.get("trackId") ?? "");
  if (!Number.isInteger(trackId) || trackId <= 0) return Response.json({ error: "bad track id" }, { status: 400 });
  try {
    const streams = await scStreams(trackId);
    const remote = streams?.progressive ? await scStreamUrl(streams.progressive) : null;
    if (!remote) return Response.json({ error: "progressive stream unavailable" }, { status: 404 });
    return await proxyAudio(req, remote);
  } catch {
    return Response.json({ error: "stream lookup failed" }, { status: 502 });
  }
}

export async function GET(req: NextRequest) {
  return handle(req);
}

export async function HEAD(req: NextRequest) {
  return handle(req);
}
