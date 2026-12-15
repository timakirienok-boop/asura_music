// Adds NEW artists + tracks to src/data/catalog.json (additive — existing artists/tracks are kept as-is).
// Run: node scripts/add-artists.mjs
// For every track we prefer an embeddable official clip. If only an audio version exists,
// the track is stored with hasClip=false and the player plays it in cover mode (see store.ts).
import fs from "node:fs";
import { searchYouTube as _search, isEmbeddable } from "../src/lib/youtube.ts";

async function searchYouTube(q, n) {
  for (let k = 0; k < 4; k++) {
    try {
      return await _search(q, n);
    } catch {
      await new Promise((r) => setTimeout(r, 800 * (k + 1)));
    }
  }
  return [];
}

const NEW = [
  {
    name: "Егор Крид",
    genre: "RU Pop / Rap",
    key: ["егор крид", "egor kreed"],
    aliases: ["egor kreed", "Kreed", "егор крид"],
    titles: ["Самая самая", "Невеста", "Будильник", "Мне нравится", "Сердцеедка", "Потрачу"],
  },
  {
    name: "OBLADAET",
    genre: "RU Rap",
    key: ["obladaet", "обладает"],
    aliases: ["обладает", "obladaet"],
    titles: ["AA", "WYS", "MONSTER TRAKK", "BRITNEY", "Forks & Knives", "KENNY"],
  },
  {
    name: "YASMI",
    genre: "RU Rap / R&B",
    key: ["yasmi", "ясми"],
    aliases: ["ясми", "yasmi"],
    // NOTE: generic "official music video" search mixes in an unrelated namesake singer,
    // so YASMI is filled only from her own collabs / channel.
    fillQueries: ["YASMI Скриптонит В городе ветрено", "YASMI OBLADAET CLAUS", "YASMI OR WHAT"],
    titles: ["OR WHAT", "мовалола", "В городе ветрено", "Lord", "Подарок Джорджа", "CLAUS"],
  },
  {
    name: "IVOXYGEN",
    genre: "Rage / Emo Rap",
    key: ["ivoxygen"],
    aliases: ["ivoxygen"],
    titles: ["casino143", "VISION", "TEEN", "acid blue", "YOUNG KID", "plateau"],
  },
  {
    name: "ICEGERGERT",
    genre: "RU Rap",
    key: ["icegergert"],
    aliases: ["айсгергерт", "icegergert"],
    titles: ["Зайти выйти", "Грабитель 78", "БАНК", "Беспредел.ru", "Flirt", "Irkutsk power"],
  },
  {
    name: "LIL KRYSTALLL",
    genre: "RU Rap",
    key: ["Lil Krystalll"],
    aliases: ["лил кристалл", "Lil Krystalll"],
    titles: ["Air Force 1", "Кристина", "КУКЛА", "Каждый день", "4ДНЯ", "MB"],
  },
  {
    name: "Toxi$",
    genre: "RU Rap",
    key: ["toxis", "toxi"],
    aliases: ["toxis", "токсис"],
    titles: ["I GOT U", "NOTHING", "Hurtz", "I Say Ya", "NaNaNa", "Крит"],
  },
];

const PER_ARTIST = 6;
const BAD = /(reaction|react|type beat|slowed|sped up|speed up|nightcore|remix|cover|karaoke|instrumental|8d|bass boosted|1 hour|10 hours|mix|playlist|compilation|interview|full album|tiktok|reverb|freestyle session|live at|behind the|documentary|shorts|#shorts|snippet|leak|prod\.|текст песни|lyrics video|fan)/i;

const norm = (s) =>
  s.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9а-яё]+/g, " ").replace(/\s+/g, " ").trim();
const slugify = (s) => norm(s).replace(/ /g, "-") || "artist";
const keysOf = (a) => (a.key ?? [norm(a.name)]).map(norm);
// whole-word match only: prevents "toxi" matching "toxic" or "yasmi" matching "Yasmin"
const keyHit = (hay, keys) => keys.some((k) => ` ${hay} `.includes(` ${k} `));

/** A real music video vs. an audio-only upload (Topic channel / "official audio" / lyrics). */
function hasClip(r) {
  if (/-\s*Topic$/i.test(r.channel)) return false;
  if (/official audio|lyric/i.test(r.title)) return false;
  return true;
}

function clean(title, artist) {
  let t = title
    .replace(/\s*[\(\[][^\)\]]*(official|video|audio|lyric|visualizer|music video|hd|4k|explicit|clip|премьера[^\)\]]*)[^\)\]]*[\)\]]/gi, "")
    .replace(/\s*\|.*$/, "")
    .trim();
  const parts = t.split(/\s[-–—]\s/);
  if (parts.length > 1 && norm(parts[0]).includes(norm(artist).split(" ")[0])) t = parts.slice(1).join(" - ");
  return t.trim() || title;
}

function score(r, keys) {
  let s = 0;
  const ch = norm(r.channel);
  if (keyHit(ch, keys)) s += 3;
  if (/official|клип|премьера/i.test(r.title)) s += 2;
  if (/vevo|topic/i.test(r.channel)) s += 1;
  if (/lyric/i.test(r.title)) s -= 1;
  if (r.duration >= 130 && r.duration <= 300) s += 1;
  if (BAD.test(r.title)) s -= 6;
  return s;
}

async function pickFor(a, title) {
  const keys = keysOf(a);
  const res = await searchYouTube(`${a.name} ${title}`, 12);
  const t0 = norm(title).split(" ").filter(Boolean)[0];
  const cands = res
    .filter((r) => r.duration >= 95 && r.duration <= 420)
    .filter((r) => {
      const hay = norm(r.title + " " + r.channel);
      return keyHit(hay, keys) && (!t0 || hay.includes(t0));
    })
    .map((r) => ({ r, s: score(r, keys) }))
    .filter((x) => x.s > -3)
    .sort((x, y) => y.s - x.s);
  for (const c of cands.slice(0, 3)) if (await isEmbeddable(c.r.ytId)) return c.r;
  return null;
}

async function fillFor(a, have, need) {
  const keys = keysOf(a);
  const got = [];
  const queries = a.fillQueries ?? [`${a.name} official music video`, `${a.name} official audio`];
  for (const q of queries) {
    if (got.length >= need) break;
    const res = await searchYouTube(q, 20);
    for (const r of res) {
      if (got.length >= need) break;
      if (have.has(r.ytId) || got.some((g) => g.ytId === r.ytId)) continue;
      if (r.duration < 95 || r.duration > 420) continue;
      const hay = norm(r.title + " " + r.channel);
      if (!keyHit(hay, keys)) continue;
      if (BAD.test(r.title)) continue;
      if (!(await isEmbeddable(r.ytId))) continue;
      const t = clean(r.title, a.name);
      if (norm(t) === norm(a.name)) continue;
      if (got.some((g) => norm(g.cleanTitle) === norm(t))) continue;
      got.push({ ...r, cleanTitle: t });
    }
  }
  return got;
}

async function deezer(path) {
  for (let k = 0; k < 3; k++) {
    try {
      const r = await fetch("https://api.deezer.com" + path, { signal: AbortSignal.timeout(8000) });
      const j = await r.json();
      if (j?.error?.code === 4) {
        await new Promise((r) => setTimeout(r, 1500));
        continue;
      }
      return j;
    } catch {}
  }
  return null;
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const catalog = JSON.parse(fs.readFileSync("src/data/catalog.json", "utf8"));
const seenYt = new Set(catalog.tracks.map((t) => t.ytId));
const haveSlugs = new Set(catalog.artists.map((a) => a.slug));
let addedTracks = 0;

for (const a of NEW) {
  const slug = slugify(a.name);
  if (haveSlugs.has(slug)) {
    console.log("SKIP already present:", a.name);
    continue;
  }
  const found = [];
  for (const t of a.titles) {
    const r = await pickFor(a, t);
    if (r && !found.some((f) => f.ytId === r.ytId || norm(f.cleanTitle) === norm(t)) && !seenYt.has(r.ytId)) found.push({ ...r, cleanTitle: t });
  }
  if (found.length < PER_ARTIST) {
    const have = new Set([...seenYt, ...found.map((f) => f.ytId)]);
    found.push(...(await fillFor(a, have, PER_ARTIST - found.length)));
  }
  const tracks = [];
  for (const f of found.slice(0, PER_ARTIST)) {
    if (seenYt.has(f.ytId)) continue;
    seenYt.add(f.ytId);
    tracks.push({ ytId: f.ytId, title: f.cleanTitle, artist: a.name, duration: f.duration, cover: f.thumb, album: "", hasClip: hasClip(f) });
  }
  if (!tracks.length) {
    console.log("NO TRACKS FOUND:", a.name);
    continue;
  }
  const artist = { name: a.name, slug, genre: a.genre, aliases: a.aliases ?? [], image: "" };
  // Deezer enrichment (artist photo + square album covers)
  const ja = await deezer(`/search/artist?q=${encodeURIComponent(a.name.replace(/ & .*/, ""))}&limit=1`);
  artist.image = ja?.data?.[0]?.picture_big ?? "";
  await sleep(120);
  for (const t of tracks) {
    const q = `artist:"${a.name.replace(/ & .*/, "").replace(/"/g, "")}" track:"${t.title.replace(/"/g, "")}"`;
    const j = await deezer(`/search?q=${encodeURIComponent(q)}&limit=1`);
    const hit = j?.data?.[0];
    if (hit?.album?.cover_big) {
      t.cover = hit.album.cover_big;
      t.album = hit.album.title ?? "";
    }
    await sleep(110);
  }
  if (!artist.image) artist.image = tracks[0]?.cover ?? "";
  catalog.artists.push(artist);
  catalog.tracks.push(...tracks);
  addedTracks += tracks.length;
  console.log(a.name, tracks.length, tracks.map((t) => `${t.title}${t.hasClip ? "" : " [audio-only]"}`).join(" | "));
}

fs.writeFileSync("src/data/catalog.json", JSON.stringify(catalog));
console.log("DONE artists", catalog.artists.length, "tracks", catalog.tracks.length, "added", addedTracks);
