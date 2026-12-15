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
  // ---- SoundCloud generation: hand-picked official uploads (id / title / length; clip:false = audio only) ----
  {
    name: "FORTUNA 812",
    genre: "Cloud Rap",
    aliases: ["фортуна", "фортуна 812", "fortuna 812", "fortuna"],
    videos: [
      { id: "XRzVc3ZBx1c", title: "ParisLove", duration: 112 },
      { id: "geHiScBdnUA", title: "Closer To Her", duration: 139 },
      { id: "kQPh3PccY7M", title: "go with me", duration: 95 },
      { id: "Pd1-FzEI4Oc", title: "TryToFriend", duration: 113, clip: false },
      { id: "-Nf7Mh93aYA", title: "FUTURA", duration: 93 },
      { id: "jJXGzG2s6IE", title: "Простужен", duration: 95 },
    ],
  },
  {
    name: "MAYOT",
    genre: "RU Rap",
    aliases: ["майот", "mayot"],
    videos: [
      { id: "SNz5H1PnE1E", title: "Не поменяло", duration: 144 },
      { id: "CNGE3sFBjys", title: "High", duration: 148 },
      { id: "brsJw3U6AGU", title: "Лилия", duration: 109 },
      { id: "jlZ8MW4nYl0", title: "Лондон", duration: 210 },
      { id: "aqKuKy29lD0", title: "Сможем ли Мы", duration: 187 },
      { id: "hTVa_KHJNRQ", title: "Будет лучше", duration: 162, clip: false },
    ],
  },
  {
    name: "MADK1D",
    genre: "Cloud Rap",
    aliases: ["madk1d", "мадк1д"],
    videos: [
      { id: "3KVuiRBk5RI", title: "дырки в штанах", duration: 109 },
      { id: "N9ZjkSrsZRA", title: "8 миля", duration: 117 },
      { id: "J7NFL-eOxiQ", title: "ДИНАСТИЯ", duration: 165 },
      { id: "vz0b4O6_Ag8", title: "питер паркер", duration: 137 },
      { id: "GaGOwFAlwkU", title: "ты че обиделась", duration: 90, clip: false },
      { id: "rHIer9aa6PI", title: "Толпы", duration: 110 },
    ],
  },
  {
    name: "Вышел Покурить",
    genre: "Cloud Rap",
    aliases: ["вышел покурить", "vyshel pokurit"],
    videos: [
      { id: "Ak7P6OFpOo4", title: "ангелы тоже плачут", duration: 226 },
      { id: "-ofvqUPA8B4", title: "сопротивление", duration: 216 },
      { id: "OTcqZvJkM_k", title: "на дне черной воды", duration: 186 },
      { id: "HcPXeHY7eeA", title: "пока все спят", duration: 298 },
      { id: "qi98XqkSGK4", title: "кино", duration: 178 },
      { id: "1gM7i1Bu67A", title: "никому не нужны", duration: 106 },
    ],
  },
  {
    name: "Чёрный Принц",
    genre: "RU Rap",
    aliases: ["черный принц", "чёрный принц", "cherny prints"],
    videos: [
      { id: "1ejQNEphDEk", title: "Звёзды", duration: 211, clip: false },
      { id: "pGSc5QgtBPs", title: "Бывает так", duration: 216, clip: false },
      { id: "xvA-_Jyw9ls", title: "Говорят...", duration: 229, clip: false },
      { id: "1XnOezc03XA", title: "На**ли Sheффа", duration: 230, clip: false },
      { id: "gOUx3DFmvgM", title: "Правда", duration: 282 },
    ],
  },
  {
    name: "Тёмный Принц",
    genre: "Cloud Rap",
    aliases: ["темный принц", "тёмный принц", "dark prince"],
    videos: [
      { id: "zehekfEnIcQ", title: "вклубе", duration: 100, clip: false },
      { id: "rkOMun42hkc", title: "овердоз", duration: 89 },
      { id: "KcYaVXGDI5c", title: "утекай", duration: 101, clip: false },
      { id: "R2KxGzTI9gA", title: "одной из", duration: 166, clip: false },
      { id: "ZUYN1EBWqkY", title: "one more time", duration: 111, clip: false },
      { id: "9rStD5w19Oo", title: "отвратительный король", duration: 112, clip: false },
    ],
  },
  {
    // already in the catalogue — only new songs are appended
    name: "OG Buda",
    genre: "RU Rap",
    videos: [
      { id: "2f5KgODC5p0", title: "6AM в Будапеште", duration: 194 },
      { id: "J67HMDK6rMQ", title: "Сделай Мне Приятно Щас", duration: 144 },
      { id: "xQv4JsaBeTo", title: "Бандит", duration: 226 },
    ],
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
  const exists = haveSlugs.has(slug);
  const found = [];
  if (a.videos) {
    // hand-picked official uploads; clip:false marks audio-only (Topic) versions
    for (const v of a.videos) {
      if (seenYt.has(v.id)) continue;
      if (await isEmbeddable(v.id)) found.push({ ytId: v.id, cleanTitle: v.title, duration: v.duration, thumb: `https://i.ytimg.com/vi/${v.id}/mqdefault.jpg`, clip: v.clip !== false });
      else console.log("  not embeddable, skipped:", a.name, "-", v.title);
    }
  } else if (!exists) {
    for (const t of a.titles) {
      const r = await pickFor(a, t);
      if (r && !found.some((f) => f.ytId === r.ytId || norm(f.cleanTitle) === norm(t)) && !seenYt.has(r.ytId)) found.push({ ...r, cleanTitle: t });
    }
    if (found.length < PER_ARTIST) {
      const have = new Set([...seenYt, ...found.map((f) => f.ytId)]);
      found.push(...(await fillFor(a, have, PER_ARTIST - found.length)));
    }
  }
  const tracks = [];
  for (const f of found.slice(0, a.videos ? found.length : PER_ARTIST)) {
    if (seenYt.has(f.ytId)) continue;
    seenYt.add(f.ytId);
    tracks.push({ ytId: f.ytId, title: f.cleanTitle, artist: a.name, duration: f.duration, cover: f.thumb, album: "", hasClip: f.clip ?? hasClip(f) });
  }
  if (!tracks.length) {
    console.log(exists ? "nothing new for" : "NO TRACKS FOUND:", a.name);
    continue;
  }
  const artist = { name: a.name, slug, genre: a.genre, aliases: a.aliases ?? [], image: "" };
  // Deezer enrichment (artist photo + square album covers)
  if (!exists) {
    const ja = await deezer(`/search/artist?q=${encodeURIComponent(a.name.replace(/ & .*/, ""))}&limit=1`);
    artist.image = ja?.data?.[0]?.picture_big ?? "";
    await sleep(120);
  }
  for (const t of tracks) {
    const q = `artist:"${a.name.replace(/ & .*/, "").replace(/"/g, "")}" track:"${t.title.replace(/"/g, "")}"`;
    const j = await deezer(`/search?q=${encodeURIComponent(q)}&limit=1`);
    const hit = j?.data?.[0];
    if (hit?.album?.cover_big && norm(hit.artist?.name ?? "").includes(norm(a.name).split(" ")[0])) {
      t.cover = hit.album.cover_big;
      t.album = hit.album.title ?? "";
    }
    await sleep(110);
  }
  if (!exists) {
    if (!artist.image) artist.image = tracks[0]?.cover ?? "";
    catalog.artists.push(artist);
    haveSlugs.add(slug);
  }
  catalog.tracks.push(...tracks);
  addedTracks += tracks.length;
  console.log(a.name, tracks.length, tracks.map((t) => `${t.title}${t.hasClip ? "" : " [audio-only]"}`).join(" | "));
}

fs.writeFileSync("src/data/catalog.json", JSON.stringify(catalog));
console.log("DONE artists", catalog.artists.length, "tracks", catalog.tracks.length, "added", addedTracks);
