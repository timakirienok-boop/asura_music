// SoundCloud lookup for the hybrid player's background audio (see lib/bgaudio.tsx).
// Uses the public web API that SoundCloud's own embed player calls — no key of our own.

const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36";

export type ScTrack = { id: number; title: string; user: string; duration: number; url: string }; // seconds; url = track page
export type ScStreams = { progressive?: string; hls?: string; duration: number; permalink: string };

let client: { id: string; at: number } | null = null;

async function getText(url: string, timeout = 9000) {
  const res = await fetch(url, { headers: { "User-Agent": UA, "Accept-Language": "en-US,en;q=0.9" }, redirect: "follow", signal: AbortSignal.timeout(timeout) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.text();
}

/** The web player's client id, read from soundcloud.com and cached for half an hour. */
export async function scClientId(force = false): Promise<string | null> {
  if (!force && client && Date.now() - client.at < 30 * 60_000) return client.id;
  try {
    const html = await getText("https://soundcloud.com");
    const m = html.match(/__sc_hydration = (\[.*?\]);<\/script>/s);
    const id = m ? (JSON.parse(m[1]) as { hydratable: string; data: { id?: string } }[]).find((h) => h.hydratable === "apiClient")?.data?.id : undefined;
    if (!id) return null;
    client = { id, at: Date.now() };
    return id;
  } catch {
    return null;
  }
}

async function api(path: string): Promise<any | null> {
  for (let attempt = 0; attempt < 2; attempt++) {
    const id = await scClientId(attempt > 0);
    if (!id) return null;
    try {
      const r = await fetch(`https://api-v2.soundcloud.com${path}${path.includes("?") ? "&" : "?"}client_id=${id}`, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(9000) });
      if (r.status === 401 || r.status === 403) {
        client = null; // key rotated — read a fresh one and retry once
        continue;
      }
      return r.ok ? await r.json() : null;
    } catch {
      return null;
    }
  }
  return null;
}

export async function scSearch(query: string, limit = 10): Promise<ScTrack[]> {
  const j = await api(`/search/tracks?q=${encodeURIComponent(query)}&limit=${limit}`);
  return ((j?.collection ?? []) as any[])
    .filter((t) => t?.id && t.policy !== "BLOCK" && t.streamable !== false && t.public !== false)
    .map((t) => ({ id: t.id, title: String(t.title ?? ""), user: String(t.user?.username ?? ""), duration: Math.round((t.duration ?? 0) / 1000), url: String(t.permalink_url ?? "") }));
}

/**
 * Playable streams of a track. The transcodings listed in search results are stale (they 404),
 * so they are read from the track itself: a plain MP3 when there is one, otherwise AAC over HLS.
 */
export async function scStreams(trackId: number): Promise<ScStreams | null> {
  const t = await api(`/tracks/${trackId}`);
  if (!t || t.policy === "BLOCK" || t.streamable === false) return null;
  const list: any[] = t.media?.transcodings ?? [];
  const pick = (protocol: string, mime: RegExp) =>
    list
      .filter((x) => x.format?.protocol === protocol && mime.test(x.format?.mime_type ?? "") && !x.snipped)
      .sort((a, b) => (b.quality === "hq" ? 1 : 0) - (a.quality === "hq" ? 1 : 0))[0];
  const progressive = pick("progressive", /mpeg/);
  const hls = pick("hls", /mp4/);
  if (!progressive && !hls) return null;
  return { progressive: progressive?.url, hls: hls?.url, duration: Math.round((t.duration ?? 0) / 1000), permalink: String(t.permalink_url ?? "") };
}

/** Turns a transcoding endpoint into a short-lived stream URL. */
export async function scStreamUrl(transcoding: string): Promise<string | null> {
  const j = await api(transcoding.replace("https://api-v2.soundcloud.com", ""));
  return typeof j?.url === "string" ? j.url : null;
}

const norm = (s: string) =>
  s
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9а-яё]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

// a different take of the same song: never what the listener expects
const ALT = /(remix|cover|karaoke|instrumental|slowed|sped|speed|reverb|nightcore|\blive\b|mashup|type beat|bootleg|\bmix\b|\bedit\b|snippet|leak|preview|teaser|8 d|8d|\bbass\b|\bx\b|\bflip\b|\bdub\b|remake|freestyle|intro|extended|rework|refix|re fart|\bvip\b|acappella|stem|jazz|piano|acoustic|orchestral|symphonic|parody|meme|lofi|lo fi|chopped|screwed|reversed)/;
const JUNK = /(flvto|reaction|full album|\bhour\b)/;

/** The bare "Artist - Song" of an upload title: no (feat. …), [brackets], track numbers or "official audio". */
function core(s: string) {
  return norm(
    s
      .replace(/\([^)]*\)|\[[^\]]*\]/g, " ")
      .replace(/\b(feat|ft|prod|produced by)\.?\s.*$/i, " ")
      .replace(/^\d+\s*[.\-]\s*/, " ")
      .replace(/\b(official (audio|video|music video|visualizer)|audio|video|lyrics|hd|hq|4k|explicit|remaster(ed)?)\b/gi, " "),
  );
}

/**
 * Candidates for artist + title, best first. Accepted: the same song (whole words) uploaded by
 * the artist, or a re-upload titled exactly "Artist - Song" — never a remix / instrumental /
 * slowed / mashup version. Catalogue lengths come from the YouTube clip and can differ a lot
 * from the song itself, so length only breaks ties (and rules out snippets and mismatches).
 */
export function scRank(tracks: ScTrack[], artist: string, title: string, duration: number): ScTrack[] {
  const ti = norm(title);
  const a = norm(artist);
  const aTok = a.split(" ").reduce((best, w) => (w.length >= 3 && w.length > best.length ? w : best), "");
  if (!ti || !aTok) return [];
  const wantAlt = ALT.test(ti);
  const scored: { t: ScTrack; s: number }[] = [];
  for (const t of tracks) {
    const titleN = norm(t.title);
    const userN = norm(t.user);
    if (t.duration < 45 || JUNK.test(titleN) || (!wantAlt && ALT.test(titleN))) continue;
    const c = core(t.title);
    const exact = c === ti || c === `${a} ${ti}` || c === `${aTok} ${ti}` || c === `${ti} ${a}` || c === `${ti} ${aTok}`;
    const official = ` ${userN} `.includes(` ${aTok} `);
    const songHit = exact || (ti.length >= 3 && ` ${titleN} `.includes(` ${ti} `));
    if (!songHit || (!official && !exact)) continue;
    if (!official && duration > 0 && (t.duration < duration * 0.6 || t.duration > duration * 1.5)) continue;
    let s = 4 + (official ? 5 : 3) + (exact ? 3 : 0);
    if (duration > 0) {
      const dd = Math.abs(t.duration - duration);
      s += dd <= 3 ? 3 : dd <= 10 ? 2 : dd <= 25 ? 1 : 0;
    }
    scored.push({ t, s });
  }
  return scored.sort((x, y) => y.s - x.s).map((x) => x.t);
}
