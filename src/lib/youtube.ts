// Lightweight YouTube scraping helpers (no API key required).
// NOTE: only erasable TypeScript syntax is used so Node can run this file directly in scripts.

export type YTResult = {
  ytId: string;
  title: string;
  channel: string;
  duration: number; // seconds
  thumb: string;
};

const HEADERS: Record<string, string> = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36",
  "Accept-Language": "en-US,en;q=0.9",
  Cookie: "CONSENT=YES+cb; SOCS=CAI",
};

export function parseDuration(text: string | undefined | null): number {
  if (!text) return 0;
  const parts = text.split(":").map((p) => parseInt(p, 10));
  if (parts.some((n) => Number.isNaN(n))) return 0;
  return parts.reduce((acc, n) => acc * 60 + n, 0);
}

function extractInitialData(html: string): any | null {
  const marker = "ytInitialData = ";
  const start = html.indexOf(marker);
  if (start === -1) return null;
  const begin = html.indexOf("{", start);
  let depth = 0;
  let inStr = false;
  let esc = false;
  for (let i = begin; i < html.length; i++) {
    const c = html[i];
    if (inStr) {
      if (esc) esc = false;
      else if (c === "\\") esc = true;
      else if (c === '"') inStr = false;
      continue;
    }
    if (c === '"') inStr = true;
    else if (c === "{") depth++;
    else if (c === "}") {
      depth--;
      if (depth === 0) {
        try {
          return JSON.parse(html.slice(begin, i + 1));
        } catch {
          return null;
        }
      }
    }
  }
  return null;
}

function findAll(node: any, key: string, out: any[] = []): any[] {
  if (!node || typeof node !== "object") return out;
  if (Array.isArray(node)) {
    for (const n of node) findAll(n, key, out);
    return out;
  }
  for (const k of Object.keys(node)) {
    if (k === key) out.push(node[k]);
    else findAll(node[k], key, out);
  }
  return out;
}

export function ytThumb(id: string) {
  return `https://i.ytimg.com/vi/${id}/mqdefault.jpg`;
}

export async function searchYouTube(query: string, limit = 12): Promise<YTResult[]> {
  const url = `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}&sp=EgIQAQ%253D%253D&hl=en`;
  const res = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(9000) });
  if (!res.ok) return [];
  const html = await res.text();
  const data = extractInitialData(html);
  if (!data) return [];
  const renderers = findAll(data, "videoRenderer");
  const out: YTResult[] = [];
  for (const v of renderers) {
    if (!v?.videoId) continue;
    const duration = parseDuration(v.lengthText?.simpleText);
    if (!duration) continue; // live / shorts without length
    out.push({
      ytId: v.videoId,
      title: (v.title?.runs?.map((r: any) => r.text).join("") ?? "").trim(),
      channel: (v.ownerText?.runs?.[0]?.text ?? "").trim(),
      duration,
      thumb: ytThumb(v.videoId),
    });
    if (out.length >= limit) break;
  }
  return out;
}

export async function fetchYouTubePlaylist(listId: string, limit = 120): Promise<YTResult[]> {
  const res = await fetch(`https://www.youtube.com/playlist?list=${encodeURIComponent(listId)}&hl=en`, {
    headers: HEADERS,
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) return [];
  const data = extractInitialData(await res.text());
  if (!data) return [];
  const items = findAll(data, "playlistVideoRenderer");
  const out: YTResult[] = [];
  for (const v of items) {
    if (!v?.videoId) continue;
    const duration = parseInt(v.lengthSeconds ?? "0", 10);
    if (!duration) continue;
    out.push({
      ytId: v.videoId,
      title: (v.title?.runs?.map((r: any) => r.text).join("") ?? "").trim(),
      channel: (v.shortBylineText?.runs?.[0]?.text ?? "").replace(/ - Topic$/, "").trim(),
      duration,
      thumb: ytThumb(v.videoId),
    });
    if (out.length >= limit) break;
  }
  return out;
}

export async function isEmbeddable(ytId: string): Promise<boolean> {
  try {
    const r = await fetch(
      `https://www.youtube.com/oembed?url=${encodeURIComponent("https://www.youtube.com/watch?v=" + ytId)}&format=json`,
      { signal: AbortSignal.timeout(6000) },
    );
    return r.ok;
  } catch {
    return true;
  }
}
