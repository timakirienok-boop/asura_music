import type { NextRequest } from "next/server";

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36";
const MEDIA_DOMAINS = ["soundcloud.cloud", "soundcloud.com", "sndcdn.com"];

/** Only SoundCloud's public media hosts are eligible for the audio proxy. */
export function isAllowedAudioUrl(value: string): boolean {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:") return false;
    const host = url.hostname.toLowerCase();
    return MEDIA_DOMAINS.some((domain) => host === domain || host.endsWith(`.${domain}`));
  } catch {
    return false;
  }
}

export function localMp3Url(trackId: number) {
  return `/api/audio/stream?trackId=${trackId}`;
}

export function localHlsUrl(trackId: number) {
  return `/api/audio/hls?trackId=${trackId}`;
}

/**
 * Stream a SoundCloud media response without buffering the whole track. Range requests are
 * important for seeking, and same-origin responses can be captured by MediaElementSourceNode.
 */
export async function proxyAudio(req: NextRequest, remoteUrl: string): Promise<Response> {
  if (!isAllowedAudioUrl(remoteUrl)) return Response.json({ error: "unsupported media host" }, { status: 400 });
  const headers = new Headers({ "User-Agent": UA });
  for (const name of ["range", "if-range"]) {
    const value = req.headers.get(name);
    if (value) headers.set(name, value);
  }
  try {
    const upstream = await fetch(remoteUrl, { headers, redirect: "follow", method: req.method });
    const finalUrl = upstream.url || remoteUrl;
    if (!isAllowedAudioUrl(finalUrl)) {
      await upstream.body?.cancel();
      return Response.json({ error: "unsupported media redirect" }, { status: 400 });
    }
    const responseHeaders = new Headers();
    for (const name of ["content-type", "content-length", "content-range", "accept-ranges", "etag", "last-modified"]) {
      const value = upstream.headers.get(name);
      if (value) responseHeaders.set(name, value);
    }
    responseHeaders.set("Cache-Control", "public, max-age=300");
    responseHeaders.set("Access-Control-Allow-Origin", "*");
    responseHeaders.set("X-Content-Type-Options", "nosniff");

    // A SoundCloud HLS URL can point to a master playlist. If a variant playlist is
    // requested through /api/audio/media, rewrite its segments too instead of returning
    // cross-origin URLs that Web Audio cannot capture.
    const contentType = upstream.headers.get("content-type") ?? "";
    const isPlaylist = upstream.status === 200 && (
      contentType.includes("mpegurl") || contentType.includes("m3u8") || new URL(finalUrl).pathname.endsWith(".m3u8")
    );
    if (isPlaylist && req.method !== "HEAD") {
      const trackId = Number(new URL(req.url).searchParams.get("trackId") ?? "");
      if (Number.isInteger(trackId) && trackId > 0) {
        const playlist = rewriteHlsPlaylist(await upstream.text(), finalUrl, trackId);
        responseHeaders.delete("content-length");
        responseHeaders.set("Content-Type", "application/vnd.apple.mpegurl; charset=utf-8");
        responseHeaders.set("Cache-Control", "no-store");
        return new Response(playlist, { status: 200, headers: responseHeaders });
      }
    }

    return new Response(req.method === "HEAD" ? null : upstream.body, {
      status: upstream.status,
      statusText: upstream.statusText,
      headers: responseHeaders,
    });
  } catch {
    return Response.json({ error: "media upstream unavailable" }, { status: 502 });
  }
}

function localMediaUrl(trackId: number, resource: string, playlistUrl: string) {
  const absolute = new URL(resource, playlistUrl).href;
  if (!isAllowedAudioUrl(absolute)) throw new Error("unsupported HLS resource");
  return `/api/audio/media?trackId=${trackId}&url=${encodeURIComponent(absolute)}`;
}

/**
 * Make every playlist, initialization segment, media segment and key same-origin. hls.js and
 * native HLS then both fetch through our origin instead of trying to read cross-origin audio.
 */
export function rewriteHlsPlaylist(text: string, playlistUrl: string, trackId: number): string {
  return text.split("\n").map((line) => {
    const ending = line.endsWith("\r") ? "\r" : "";
    const body = ending ? line.slice(0, -1) : line;
    const trimmed = body.trim();
    if (!trimmed) return line;
    if (trimmed.startsWith("#")) {
      const rewritten = body.replace(/URI="([^"]+)"/g, (_match, uri: string) => `URI="${localMediaUrl(trackId, uri, playlistUrl)}"`);
      return rewritten + ending;
    }
    const start = body.indexOf(trimmed);
    const end = start + trimmed.length;
    return body.slice(0, start) + localMediaUrl(trackId, trimmed, playlistUrl) + body.slice(end) + ending;
  }).join("\n");
}
