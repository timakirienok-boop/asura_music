export type YandexMeta = {
  title: string;
  artist: string;
  album?: string;
  cover?: string;
  duration?: number;
};

export type YandexSource = {
  platform: "yandex";
  name: string;
  cover: string;
  items: YandexMeta[];
};

const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36";

const YANDEX_HOSTS = new Set(["music.yandex.ru", "music.yandex.com", "music.yandex.by", "music.yandex.kz", "music.yandex.ua"]);

export function isYandexHost(host: string) {
  return YANDEX_HOSTS.has(host.replace(/^www\./, "").replace(/^m\./, ""));
}

function str(value: unknown): string {
  return typeof value === "string" || typeof value === "number" ? String(value).trim() : "";
}

function decodeHtml(value: string) {
  return value
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#0?39;|&apos;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&nbsp;/gi, " ")
    .trim();
}

function artistOf(o: any): string {
  const list = o?.artists ?? o?.byArtist ?? o?.artistsList;
  if (Array.isArray(list)) {
    const names = list.map((a: any) => str(a?.name ?? a?.title ?? (typeof a === "string" ? a : ""))).filter(Boolean);
    if (names.length) return names.join(", ");
  }
  if (typeof list === "string") return list;
  const one = o?.artist ?? o?.author ?? o?.subtitle;
  if (typeof one === "string") return one;
  return str(one?.name ?? one?.title);
}

function albumOf(o: any): string {
  const album = o?.album ?? o?.albums?.[0];
  if (typeof album === "string") return album;
  return str(album?.title ?? album?.name);
}

function coverOf(o: any): string {
  let uri = str(o?.coverUri ?? o?.cover?.uri ?? o?.cover?.url ?? o?.image ?? o?.albums?.[0]?.coverUri ?? o?.album?.coverUri ?? o?.album?.image ?? o?.albums?.[0]?.image);
  if (Array.isArray(o?.image)) uri = str(o.image[0]?.url ?? o.image[0]);
  if (typeof o?.image === "object" && !Array.isArray(o.image)) uri = str(o.image.url ?? o.image);
  if (Array.isArray(o?.album?.image)) uri = str(o.album.image[0]?.url ?? o.album.image[0]);
  if (typeof o?.album?.image === "object" && !Array.isArray(o.album.image)) uri = str(o.album.image.url ?? o.album.image);
  if (!uri) return "";
  if (uri.startsWith("//")) return `https:${uri}`;
  if (!/^https?:\/\//i.test(uri)) uri = `https://${uri}`;
  return uri.replace(/%%/g, "400x400");
}

function durationOf(o: any): number | undefined {
  const ms = Number(o?.durationMs);
  if (Number.isFinite(ms) && ms > 0) return Math.round(ms / 1000);
  const duration = Number(o?.duration);
  if (Number.isFinite(duration) && duration > 0) return Math.round(duration > 10000 ? duration / 1000 : duration);
  if (typeof o?.duration === "string") {
    const iso = o.duration.match(/^P(?:\d+D)?T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+(?:\.\d+)?)S)?$/i);
    if (iso) return Math.round(Number(iso[1] ?? 0) * 3600 + Number(iso[2] ?? 0) * 60 + Number(iso[3] ?? 0));
  }
  return undefined;
}

/** Yandex track objects occur in several different public page/API shapes. */
function metaFrom(value: any): YandexMeta | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const o = value.track && typeof value.track === "object" ? value.track : value;
  const title = str(o?.title ?? o?.name);
  if (!title) return null;
  const artist = artistOf(o);
  const type = str(o?.["@type"] ?? o?.type).toLowerCase();
  const isCollection = Array.isArray(o?.volumes) || Array.isArray(o?.tracks) || o?.trackCount != null;
  const looksLikeTrack = !isCollection && Boolean(
    type.includes("musicrecording") ||
      type.includes("song") ||
      o?.durationMs != null ||
      o?.duration != null ||
      o?.trackId != null ||
      o?.byArtist ||
      (o?.album && (o?.id != null || o?.trackId != null)) ||
      (o?.albums && (o?.id != null || o?.trackId != null)),
  );
  // Avoid mistaking an album/artist/playlist card for a song when traversing page state.
  if (!looksLikeTrack) return null;
  if (!artist && o?.id == null && o?.trackId == null) return null;
  return {
    title,
    artist: artist || "Яндекс Музыка",
    album: albumOf(o) || undefined,
    cover: coverOf(o) || undefined,
    duration: durationOf(o),
  };
}

function walk(value: any, out: YandexMeta[], seen: Set<string>, depth = 0) {
  if (depth > 12 || value == null) return;
  if (Array.isArray(value)) {
    for (const item of value.slice(0, 300)) walk(item, out, seen, depth + 1);
    return;
  }
  if (typeof value !== "object") return;
  const meta = metaFrom(value);
  if (meta) {
    const key = `${meta.artist.toLowerCase()}|${meta.title.toLowerCase()}`;
    if (!seen.has(key)) {
      seen.add(key);
      out.push(meta);
    }
  }
  // Page state can be deeply nested. Only objects are traversed; strings are not eval'd.
  for (const key of Object.keys(value).slice(0, 80)) {
    const child = value[key];
    if (child && typeof child === "object") walk(child, out, seen, depth + 1);
  }
}

function balancedJson(text: string, start: number): any | null {
  const open = text[start];
  if (open !== "{" && open !== "[") return null;
  const close = open === "{" ? "}" : "]";
  let depth = 0;
  let quoted = false;
  let escaped = false;
  for (let i = start; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (escaped) escaped = false;
      else if (c === "\\") escaped = true;
      else if (c === '"') quoted = false;
      continue;
    }
    if (c === '"') {
      quoted = true;
      continue;
    }
    if (c === open) depth++;
    else if (c === close && --depth === 0) {
      try {
        return JSON.parse(text.slice(start, i + 1));
      } catch {
        return null;
      }
    }
  }
  return null;
}

function parsePage(html: string, isTrack = false): { items: YandexMeta[]; name: string; cover: string } {
  const items: YandexMeta[] = [];
  const seen = new Set<string>();
  const scripts = html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi);
  for (const match of scripts) {
    const attrs = match[1] ?? "";
    const body = match[2] ?? "";
    const isJson = /application\/ld\+json|application\/json|__NEXT_DATA__|__PRELOADED_STATE__|__INITIAL_STATE__|__STATE_PATCHES__|__next_f/i.test(attrs + body.slice(0, 300));
    if (!isJson && !body.trim().startsWith("{") && !body.trim().startsWith("[")) continue;
    let parsed: any = null;
    try {
      parsed = JSON.parse(body.trim());
    } catch {
      // Next.js flight and state-patch scripts contain one or more JSON values inside JS.
      for (const marker of ["__PRELOADED_STATE__", "__INITIAL_STATE__", "__STATE_PATCHES__", "self.__next_f.push"]) {
        const at = body.indexOf(marker);
        if (at < 0) continue;
        const start = body.slice(at).search(/[[{]/);
        if (start < 0) continue;
        parsed = balancedJson(body, at + start);
        if (parsed) break;
      }
    }
    if (parsed) walk(parsed, items, seen);
  }

  const og = (property: string) => {
    const m = html.match(new RegExp(`<meta[^>]+property=["']${property}["'][^>]+content=["']([^"']*)["']`, "i")) ??
      html.match(new RegExp(`<meta[^>]+content=["']([^"']*)["'][^>]+property=["']${property}["']`, "i"));
    return m ? decodeHtml(m[1]) : "";
  };
  const name = og("og:title") || (items[0] ? `${items[0].artist} — ${items[0].title}` : "Яндекс Музыка");
  const cover = og("og:image") || items[0]?.cover || "";

  // Some public pages expose only OpenGraph metadata for a single track.
  if (!items.length && isTrack && !/недоступна в вашем регионе|Page not found|NEXT_HTTP_ERROR_FALLBACK/i.test(html)) {
    const full = og("og:title");
    if (full && !/Яндекс Музыка/i.test(full)) {
      const parts = full.split(/\s+[—–-]\s+/);
      const title = parts.length > 1 ? parts.slice(1).join(" - ") : full;
      const artist = parts.length > 1 ? parts[0] : og("og:description");
      if (title && artist) items.push({ title, artist, cover: cover || undefined });
    }
  }
  return { items, name, cover };
}

async function getText(url: string) {
  const res = await fetch(url, {
    headers: { "User-Agent": UA, "Accept-Language": "ru-RU,ru;q=0.9,en;q=0.7" },
    redirect: "follow",
    signal: AbortSignal.timeout(12000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.text();
}

async function api(path: string): Promise<any | null> {
  try {
    const token = process.env.YANDEX_MUSIC_TOKEN?.trim();
    const res = await fetch(`https://api.music.yandex.ru${path}`, {
      headers: {
        "User-Agent": UA,
        Accept: "application/json",
        ...(token ? { Authorization: `OAuth ${token}` } : {}),
      },
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

async function itemsFromApiData(data: any): Promise<YandexMeta[]> {
  if (!data) return [];
  const items: YandexMeta[] = [];
  walk(data?.result ?? data, items, new Set<string>());
  // Playlist shorts contain ids rather than full track objects; ask for their metadata once.
  const result = data?.result;
  const shorts = Array.isArray(result?.tracks) ? result.tracks : [];
  if (shorts.length && items.length < shorts.length) {
    const ids = shorts.slice(0, 60).map((t: any) => {
      if (typeof t === "string" || typeof t === "number") return String(t);
      return t?.albumId != null && t?.id != null ? `${t.id}:${t.albumId}` : t?.id != null ? String(t.id) : "";
    }).filter(Boolean);
    if (ids.length) {
      const detailedData = await api(`/tracks/${ids.join(",")}`);
      const detailed = await itemsFromApiData(detailedData);
      for (const item of detailed) if (!items.some((x) => x.title === item.title && x.artist === item.artist)) items.push(item);
    }
  }
  return items;
}

async function fromApi(kind: string, ids: Record<string, string>): Promise<{ items: YandexMeta[]; name: string; cover: string } | null> {
  let data: any = null;
  let items: YandexMeta[] = [];
  if (kind === "track" && ids.trackId) {
    // The v2 endpoint also exposes public metadata when the legacy page/API is region-blocked.
    data = await api(`/tracks/v2/tracks/${ids.trackId}`) ?? await api(`/tracks/${ids.trackId}`);
  } else if (kind === "album" && ids.albumId) {
    data = await api(`/albums/${ids.albumId}/with-tracks`) ?? await api(`/albums/${ids.albumId}`);
  } else if (kind === "playlist" && ids.owner && ids.playlistId) {
    data = await api(`/users/${ids.owner}/playlists/${ids.playlistId}`);
  } else if (kind === "playlist" && ids.sharedId) {
    data = await api(`/playlist/${ids.sharedId}`) ?? await api(`/playlists/${ids.sharedId}`);
  }
  items = await itemsFromApiData(data);
  if (!items.length) return null;
  const result = data?.result ?? data;
  const name = str(result?.title ?? result?.name) || (items[0] ? `${items[0].artist} — ${items[0].title}` : "Яндекс Музыка");
  return { items, name, cover: coverOf(result) || items[0]?.cover || "" };
}

/**
 * Reads public metadata from a Yandex Music link and returns the same shape as other importers.
 * Audio itself is never downloaded: the existing resolver finds a playable version afterwards.
 */
export async function readYandexSource(rawUrl: string): Promise<YandexSource> {
  const u = new URL(rawUrl);
  const path = u.pathname.replace(/\/+$/, "");
  const track = path.match(/\/album\/(\d+)\/track\/(\d+)/) ?? path.match(/\/track\/(\d+)/);
  const album = !track ? path.match(/\/album\/(\d+)/) : null;
  const userPlaylist = path.match(/\/users\/([^/]+)\/playlists\/(\d+)/) ?? path.match(/\/playlist\/([^/]+)\/(\d+)/);
  const sharedPlaylist = !userPlaylist ? path.match(/\/playlists\/([a-f0-9-]{8,})/i) : null;
  const kind = track ? "track" : album ? "album" : userPlaylist || sharedPlaylist ? "playlist" : "";
  if (!kind) throw new Error("Ссылка Яндекс Музыки должна вести на трек, альбом или плейлист");

  const ids: Record<string, string> = {
    trackId: track?.[2] ?? track?.[1] ?? "",
    albumId: track?.[1] ?? album?.[1] ?? "",
    owner: userPlaylist?.[1] ?? "",
    playlistId: userPlaylist?.[2] ?? "",
    sharedId: sharedPlaylist?.[1] ?? "",
  };

  const candidates = [u.toString()];
  const alternate = new URL(u.toString());
  alternate.hostname = alternate.hostname.endsWith(".com") ? "music.yandex.ru" : "music.yandex.com";
  if (alternate.toString() !== u.toString()) candidates.push(alternate.toString());

  let lastError = "";
  for (const candidate of candidates) {
    try {
      const html = await getText(candidate);
      const parsed = parsePage(html, kind === "track");
      if (parsed.items.length) return { platform: "yandex", ...parsed };
      lastError = "Яндекс Музыка не вернул публичные сведения о треках";
    } catch (e) {
      lastError = e instanceof Error ? e.message : "Не удалось открыть ссылку";
    }
  }

  // The public web API is a fallback for pages whose HTML is rendered client-side.
  try {
    const parsed = await fromApi(kind, ids);
    if (parsed) return { platform: "yandex", ...parsed };
  } catch {
    // handled by the friendly error below
  }
  throw new Error(
    `Не удалось прочитать Яндекс Музыку${lastError ? ` (${lastError})` : ""}. Проверьте, что ссылка публичная и доступна в вашем регионе.`,
  );
}
