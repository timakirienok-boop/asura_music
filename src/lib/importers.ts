import { fetchYouTubePlaylist, isEmbeddable, searchYouTube, ytThumb, type YTResult } from "./youtube";
import { isYandexHost, readYandexSource } from "./yandex";

export type Meta = { title: string; artist: string; ytId?: string; duration?: number; cover?: string; album?: string; scId?: string };
export type SourceData = {
  platform: "spotify" | "soundcloud" | "youtube" | "apple" | "yandex";
  name: string;
  cover: string;
  items: Meta[];
};
export type ResolvedTrack = {
  ytId: string;
  title: string;
  artist: string;
  album: string;
  cover: string;
  duration: number;
  source: string;
  /** id of the original SoundCloud track (imports from SoundCloud) — lets the background player use it directly */
  scId?: string;
};

const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36";

const BAD =
  /(reaction|react |type beat|slowed|sped up|speed up|nightcore|karaoke|instrumental|8d|bass boosted|1 hour|10 hours|\bmix\b|playlist|compilation|interview|full album|tiktok|reverb|snippet|leak|cover\b)/i;

export const norm = (s: string) =>
  s
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9а-яё]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/** "ARTIST - Song (Official Video)" + channel → {title, artist} */
export function splitYtTitle(title: string, channel: string) {
  const cleaned = title
    .replace(/\s*[\(\[][^\)\]]*(official|video|audio|lyric|visualizer|music video|hd|4k|explicit|clip|prod)[^\)\]]*[\)\]]/gi, "")
    .replace(/\s*\|.*$/, "")
    .trim();
  const ch = channel.replace(/\s*-\s*Topic$/i, "").replace(/VEVO$/i, "").trim();
  const m = cleaned.split(/\s[-–—]\s/);
  if (m.length > 1) return { artist: m[0].trim() || ch, title: m.slice(1).join(" - ").trim() || cleaned };
  return { artist: ch, title: cleaned || title };
}

export function ytToTrack(r: YTResult, source = "web"): ResolvedTrack {
  const { title, artist } = splitYtTitle(r.title, r.channel);
  return { ytId: r.ytId, title, artist, album: "", cover: r.thumb, duration: r.duration, source };
}

async function getText(url: string, timeout = 12000) {
  const res = await fetch(url, { headers: { "User-Agent": UA, "Accept-Language": "en-US,en;q=0.9" }, redirect: "follow", signal: AbortSignal.timeout(timeout) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.text();
}

function pickImage(sources: { url: string }[] | undefined) {
  return sources?.[0]?.url ?? "";
}

async function readSpotify(type: string, id: string): Promise<SourceData> {
  const html = await getText(`https://open.spotify.com/embed/${type}/${id}`);
  const m = html.match(/<script id="__NEXT_DATA__" type="application\/json">(.*?)<\/script>/s);
  if (!m) throw new Error("Не удалось прочитать ссылку Spotify");
  const e = JSON.parse(m[1])?.props?.pageProps?.state?.data?.entity;
  if (!e) throw new Error("Spotify вернул пустой ответ");
  if (type === "track") {
    const artist = (e.artists ?? []).map((a: any) => a.name).join(", ");
    return {
      platform: "spotify",
      name: e.name ?? e.title,
      cover: "",
      items: [{ title: e.title ?? e.name, artist }],
    };
  }
  const items: Meta[] = (e.trackList ?? []).map((t: any) => ({
    title: String(t.title ?? ""),
    artist: String(t.subtitle ?? "").replace(/\u00a0/g, " "),
    album: type === "album" ? e.name : "",
  }));
  return { platform: "spotify", name: e.name ?? e.title ?? "Spotify", cover: pickImage(e.coverArt?.sources), items };
}

async function readYouTube(u: URL): Promise<SourceData> {
  const list = u.searchParams.get("list");
  const v = u.searchParams.get("v") || (u.hostname === "youtu.be" ? u.pathname.slice(1) : "");
  if (list && !list.startsWith("RD")) {
    const vids = await fetchYouTubePlaylist(list);
    if (!vids.length) throw new Error("Плейлист пуст или недоступен (он должен быть публичным)");
    return {
      platform: "youtube",
      name: "YouTube плейлист",
      cover: vids[0].thumb,
      items: vids.map((r) => {
        const t = splitYtTitle(r.title, r.channel);
        return { title: t.title, artist: t.artist, ytId: r.ytId, duration: r.duration, cover: r.thumb };
      }),
    };
  }
  if (v) {
    const r = await fetch(`https://www.youtube.com/oembed?url=${encodeURIComponent("https://www.youtube.com/watch?v=" + v)}&format=json`, {
      signal: AbortSignal.timeout(8000),
    });
    if (!r.ok) throw new Error("Видео недоступно для встраивания");
    const j = await r.json();
    const t = splitYtTitle(j.title, j.author_name ?? "");
    return { platform: "youtube", name: j.title, cover: ytThumb(v), items: [{ title: t.title, artist: t.artist, ytId: v, cover: ytThumb(v) }] };
  }
  throw new Error("Не нашёл ни видео, ни плейлиста в ссылке YouTube");
}

async function readSoundCloud(url: string): Promise<SourceData> {
  const html = await getText(url);
  const m = html.match(/__sc_hydration = (\[.*?\]);<\/script>/s);
  if (!m) throw new Error("Не удалось прочитать страницу SoundCloud");
  const hydration = JSON.parse(m[1]) as { hydratable: string; data: any }[];
  const toMeta = (d: any): Meta | null => {
    if (!d?.title) return null;
    let title = String(d.title);
    let artist = d.publisher_metadata?.artist || d.user?.username || "";
    const parts = title.split(/\s[-–—]\s/);
    if (parts.length > 1) {
      artist = parts[0];
      title = parts.slice(1).join(" - ");
    }
    return { title, artist, cover: (d.artwork_url ?? "").replace("-large", "-t500x500"), scId: d.id ? String(d.id) : undefined };
  };
  const playlist = hydration.find((h) => h.hydratable === "playlist")?.data;
  if (playlist) {
    const rawTracks: any[] = playlist.tracks ?? [];
    // Tracks beyond the first few come as bare ids — expand them through the public api-v2.
    const clientId = hydration.find((h) => h.hydratable === "apiClient")?.data?.id;
    const bare = rawTracks.filter((t) => t && !t.title && t.id).map((t) => t.id);
    if (clientId && bare.length) {
      const byId = new Map<number, any>();
      for (let i = 0; i < Math.min(bare.length, 60); i += 30) {
        try {
          const r = await fetch(`https://api-v2.soundcloud.com/tracks?ids=${bare.slice(i, i + 30).join(",")}&client_id=${clientId}`, {
            headers: { "User-Agent": UA },
            signal: AbortSignal.timeout(10000),
          });
          if (r.ok) for (const t of (await r.json()) as any[]) byId.set(t.id, t);
        } catch {}
      }
      for (let i = 0; i < rawTracks.length; i++) if (!rawTracks[i]?.title && byId.has(rawTracks[i]?.id)) rawTracks[i] = byId.get(rawTracks[i].id);
    }
    const items = rawTracks.map(toMeta).filter(Boolean) as Meta[];
    if (!items.length) throw new Error("SoundCloud не отдал названия треков этого сета");
    return { platform: "soundcloud", name: playlist.title ?? "SoundCloud", cover: (playlist.artwork_url ?? items[0].cover ?? "").replace("-large", "-t500x500"), items };
  }
  const sound = hydration.find((h) => h.hydratable === "sound")?.data;
  if (sound) {
    const t = toMeta(sound);
    if (t) return { platform: "soundcloud", name: sound.title, cover: t.cover ?? "", items: [t] };
  }
  if (!url.includes("/sets/")) {
    try {
      const r = await fetch(`https://soundcloud.com/oembed?format=json&url=${encodeURIComponent(url)}`, { signal: AbortSignal.timeout(8000) });
      if (r.ok) {
        const j = await r.json();
        const full = String(j.title ?? "");
        const k = full.lastIndexOf(" by ");
        const title = k > 0 ? full.slice(0, k) : full;
        const artist = k > 0 ? full.slice(k + 4) : "";
        if (title) return { platform: "soundcloud", name: title, cover: j.thumbnail_url ?? "", items: [{ title, artist: artist || j.author_name || "", cover: j.thumbnail_url }] };
      }
    } catch {}
  }
  throw new Error("Не нашёл трек или плейлист по этой ссылке SoundCloud (профили не поддерживаются)");
}

async function readApple(url: string): Promise<SourceData> {
  const html = await getText(url);
  const m = html.match(/<script[^>]*id="schema:(?:music-playlist|music-album|song)"[^>]*>(.*?)<\/script>/s);
  if (!m) throw new Error("Не удалось прочитать страницу Apple Music");
  const j = JSON.parse(m[1]);
  const og = html.match(/property="og:image" content="([^"]+)"/)?.[1] ?? "";
  const cover = og.replace(/\{w\}x\{h\}\w*\.\w+$/, "600x600bb.jpg").replace(/\d+x\d+\w*\.(jpg|png|webp)$/, "600x600bb.jpg");
  if (j.track?.length) {
    return {
      platform: "apple",
      name: j.name ?? "Apple Music",
      cover,
      items: j.track.map((t: any) => ({ title: t.name, artist: t.byArtist?.[0]?.name ?? j.byArtist?.[0]?.name ?? "" })),
    };
  }
  return { platform: "apple", name: j.name ?? "Apple Music", cover, items: [{ title: j.name, artist: j.byArtist?.[0]?.name ?? "" }] };
}

export async function readSource(rawUrl: string): Promise<SourceData> {
  let u: URL;
  try {
    u = new URL(rawUrl.trim());
  } catch {
    throw new Error("Это не похоже на ссылку");
  }
  const host = u.hostname.replace(/^www\./, "").replace(/^m\./, "");
  if (host === "open.spotify.com") {
    const m = u.pathname.match(/\/(playlist|album|track|artist)\/([A-Za-z0-9]+)/);
    if (!m) throw new Error("Ссылка Spotify должна вести на трек, альбом или плейлист");
    return readSpotify(m[1], m[2]);
  }
  if (host === "youtube.com" || host === "music.youtube.com" || host === "youtu.be") return readYouTube(u);
  if (host === "soundcloud.com" || host === "on.soundcloud.com") return readSoundCloud(u.toString());
  if (host === "music.apple.com") return readApple(u.toString());
  if (isYandexHost(host)) return readYandexSource(u.toString());
  throw new Error("Поддерживаются Spotify, SoundCloud, YouTube / YouTube Music, Apple Music и Яндекс Музыка");
}

async function deezerMeta(artist: string, title: string) {
  try {
    const q = `artist:"${artist.split(",")[0].replace(/"/g, "")}" track:"${title.replace(/\(.*?\)|\[.*?\]/g, "").replace(/"/g, "").trim()}"`;
    const r = await fetch(`https://api.deezer.com/search?q=${encodeURIComponent(q)}&limit=1`, { signal: AbortSignal.timeout(4000) });
    const j = await r.json();
    const hit = j?.data?.[0];
    if (hit?.album?.cover_big) return { cover: hit.album.cover_big as string, album: (hit.album.title as string) ?? "" };
  } catch {}
  return null;
}

/** Find a full-length, embeddable YouTube video for a track from another platform. */
export async function resolveItem(m: Meta, source: string): Promise<ResolvedTrack | null> {
  const dz = m.cover ? null : await deezerMeta(m.artist, m.title);
  if (m.ytId) {
    return {
      ytId: m.ytId,
      title: m.title,
      artist: m.artist,
      album: m.album ?? dz?.album ?? "",
      cover: m.cover || dz?.cover || ytThumb(m.ytId),
      duration: m.duration ?? 0,
      source,
      scId: m.scId,
    };
  }
  const baseTitle = m.title.replace(/\(.*?\)|\[.*?\]/g, " ");
  const words = norm(baseTitle).split(" ").filter((w) => w.length > 1);
  const artistTok = norm(m.artist.split(",")[0]).split(" ")[0] ?? "";
  let res: YTResult[] = [];
  for (let k = 0; k < 2 && !res.length; k++) {
    try {
      res = await searchYouTube(`${m.artist.split(",")[0]} ${baseTitle} official`, 12);
    } catch {}
  }
  const ranked = res
    .filter((r) => r.duration >= 90 && r.duration <= 600)
    .map((r) => {
      const hay = norm(r.title + " " + r.channel);
      const hit = words.length ? words.filter((w) => hay.includes(w)).length / words.length : 0;
      let s = hit * 5;
      if (artistTok && hay.includes(artistTok)) s += 3;
      if (/official/i.test(r.title)) s += 2;
      if (/topic|vevo/i.test(r.channel)) s += 1;
      if (/lyric/i.test(r.title)) s -= 0.5;
      if (BAD.test(r.title)) s -= 6;
      return { r, s, hit };
    })
    .filter((x) => x.hit >= 0.5 && x.s > 2)
    .sort((a, b) => b.s - a.s);
  for (const c of ranked.slice(0, 3)) {
    if (await isEmbeddable(c.r.ytId)) {
      return {
        ytId: c.r.ytId,
        title: m.title,
        artist: m.artist,
        album: m.album ?? dz?.album ?? "",
        cover: m.cover || dz?.cover || c.r.thumb,
        duration: c.r.duration,
        source,
        scId: m.scId,
      };
    }
  }
  return null;
}
