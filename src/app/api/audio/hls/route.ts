import type { NextRequest } from "next/server";
import { isAllowedAudioUrl, rewriteHlsPlaylist } from "@/lib/audioProxy";
import { scStreamUrl, scStreams } from "@/lib/soundcloud";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36";

async function handle(req: NextRequest) {
  const trackId = Number(req.nextUrl.searchParams.get("trackId") ?? "");
  if (!Number.isInteger(trackId) || trackId <= 0) return Response.json({ error: "bad track id" }, { status: 400 });
  try {
    const streams = await scStreams(trackId);
    const remote = streams?.hls ? await scStreamUrl(streams.hls) : null;
    if (!remote || !isAllowedAudioUrl(remote)) return Response.json({ error: "HLS stream unavailable" }, { status: 404 });
    const upstream = await fetch(remote, { headers: { "User-Agent": UA }, redirect: "follow" });
    const finalUrl = upstream.url || remote;
    if (!isAllowedAudioUrl(finalUrl)) return Response.json({ error: "unsupported HLS redirect" }, { status: 400 });
    if (!upstream.ok) return Response.json({ error: "HLS playlist unavailable" }, { status: upstream.status });
    const playlist = rewriteHlsPlaylist(await upstream.text(), finalUrl, trackId);
    const headers = new Headers({
      "Content-Type": "application/vnd.apple.mpegurl; charset=utf-8",
      "Cache-Control": "no-store",
      "Access-Control-Allow-Origin": "*",
      "X-Content-Type-Options": "nosniff",
    });
    return new Response(req.method === "HEAD" ? null : playlist, { status: 200, headers });
  } catch {
    return Response.json({ error: "HLS lookup failed" }, { status: 502 });
  }
}

export async function GET(req: NextRequest) {
  return handle(req);
}

export async function HEAD(req: NextRequest) {
  return handle(req);
}
