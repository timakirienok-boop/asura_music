// Pure helpers (erasable TypeScript): is a YouTube / SoundCloud upload really *this* song?
// Shared by /api/fallback and scripts/official-catalog.mjs so both apply the same rules.

export const norm = (s: string) =>
  s
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9а-яё]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/** Another take of the same song — never what the listener expects. */
const ALT =
  /(remix|cover|karaoke|instrumental|slowed|sped|speed|reverb|nightcore|\blive\b|mashup|type beat|bootleg|\bmix\b|\bedit\b|snippet|leak|preview|teaser|8 d|8d|\bbass\b|\bflip\b|\bdub\b|remake|freestyle|intro|extended|rework|refix|re fart|\bvip\b|acappella|stem|jazz|piano|acoustic|orchestral|symphonic|parody|meme|lofi|lo fi|chopped|screwed|reversed|\bclean\b|radio|demo|guitar|\d{2,4} ?hz|version)/;

const NEUTRAL =
  /\b(official (audio|video|music video|visualizer|lyric video)|full audio|audio|video|lyrics|lyric|visualizer|hd|hq|4k|explicit|remaster(ed)?|by|mv)\b/gi;

/** 2 = exactly this song, 1 = this song but with extra featured artists, 0 = not this song. */
export function matchSong(uploadTitle: string, artist: string, title: string): 0 | 1 | 2 {
  const ti = norm(title);
  const a = norm(artist);
  const aTok = a.split(" ").reduce((best, w) => (w.length >= 3 && w.length > best.length ? w : best), "");
  if (!ti || !aTok) return 0;
  const raw = uploadTitle.replace(/\b(album|original) version\b/gi, " ");
  if (ALT.test(norm(raw))) return 0;

  let extraFeat = false;
  for (const m of raw.matchAll(/\b(?:feat\.?|ft\.?|featuring)\.?\s+([^)\]]+)/gi)) {
    for (const w of norm(m[1]).split(" ").filter((x) => x.length >= 3)) {
      if (!ti.includes(w)) extraFeat = true;
    }
  }

  const bare = (t: string) =>
    norm(
      t
        .replace(/\s[|｜/]{1,2}\s.*$/, " ") // "… | Pigeons & Planes Premiere"
        .replace(/\([^)]*\)|\[[^\]]*\]/g, " ")
        .replace(/\b(feat|ft|featuring|prod|produced by)\.?\s.*$/i, " ")
        .replace(/^\d+(\.\d+)?\s*[.\-]\s*/, " ")
        .replace(NEUTRAL, " "),
    );

  // "A, B - Song" / "A x B - Song": the song is on the right, the left side lists the artists
  const dash = raw.split(/\s[-–—]\s/);
  if (dash.length >= 2) {
    const names = dash[0]
      .split(/\s*(?:,|\bx\b|&|\band\b|\bwith\b)\s*/i)
      .map(norm)
      .filter(Boolean);
    const right = bare(dash.slice(1).join(" "));
    const own = names.length === 1 && (names[0] === a || names[0] === aTok);
    const among = names.some((n) => n === a || n === aTok);
    if (among && right === ti) return own && !extraFeat ? 2 : 1;
  }

  const c = bare(raw);
  if (c === ti) return extraFeat ? 1 : 2;
  for (const pre of [a, aTok]) {
    if (pre && (c === `${pre} ${ti}` || c === `${ti} ${pre}`)) return extraFeat ? 1 : 2;
  }
  return 0;
}

/** A music video (clip) rather than an audio / lyric upload. */
export function isVideoUpload(uploadTitle: string, channel = "") {
  if (/-\s*Topic$/i.test(channel)) return false;
  if (/audio|lyric/i.test(uploadTitle)) return false;
  // \b does not work around Cyrillic, so the word boundary is spelled out
  return /official (music )?video|music video|премьера клипа|(^|[^\p{L}])клип($|[^\p{L}])|(^|[^\p{L}])video($|[^\p{L}])/iu.test(uploadTitle);
}
