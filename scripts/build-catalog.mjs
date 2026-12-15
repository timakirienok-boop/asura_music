// Builds src/data/catalog.json: artists + full-length tracks (YouTube ids, verified embeddable) + covers (Deezer).
// Run: node scripts/build-catalog.mjs
import fs from "node:fs";
import { searchYouTube as _search, isEmbeddable } from "../src/lib/youtube.ts";

async function searchYouTube(q, n) {
  for (let k = 0; k < 4; k++) {
    try {
      return await _search(q, n);
    } catch (e) {
      await new Promise((r) => setTimeout(r, 800 * (k + 1)));
    }
  }
  return [];
}

const SRC = [
  { name: "Yeat", genre: "Rage / Trap", titles: ["Monëy so big", "Gët Busy", "Poppin", "Talk", "Sorry Bout That", "Out thë way"] },
  { name: "Lucki", genre: "Cloud Rap", titles: ["Geeked Up", "Sunset", "Pop Out", "Flexing on Purpose", "Nights Like This", "Chicago Sidekick"] },
  { name: "Juice WRLD", genre: "Emo Rap", titles: ["Lucid Dreams", "All Girls Are The Same", "Robbery", "Wishing Well", "Bandit", "Come & Go"] },
  { name: "Esdeekid", genre: "UK Rage", key: ["esdeekid", "es dee kid"], aliases: ["estekid", "esdeekid", "es dee kid"], titles: ["Phantom", "4 Raws", "Rebel", "LV Sandals", "Hello", "Orbit"] },
  { name: "Playboi Carti", genre: "Rage", titles: ["Sky", "Magnolia", "Location", "Vamp Anthem", "Over", "Evil Jordan"] },
  { name: "Ken Carson", genre: "Rage / Opium", titles: ["Rock N Roll", "Jennifer's Body", "MDMA", "Freestyle 2", "Overtime", "Yale"] },
  { name: "Destroy Lonely", genre: "Rage / Opium", titles: ["NOSTYLIST", "if looks could kill", "Bleed", "Lazy", "Neptune", "Spaceghost"] },
  { name: "Kodak Black", genre: "Trap", titles: ["Transportin'", "Super Gremlin", "ZEZE", "Tunnel Vision", "Skrilla", "Wake Up in the Sky"] },
  { name: "Travis Scott", genre: "Trap", titles: ["SICKO MODE", "goosebumps", "FE!N", "HIGHEST IN THE ROOM", "ANTIDOTE", "MY EYES"] },
  { name: "Future", genre: "Trap", titles: ["Mask Off", "Wait For U", "Life Is Good", "Low Life", "March Madness", "Jumpman"] },
  { name: "Lil Uzi Vert", genre: "Rage / Trap", key: ["uzi"], titles: ["XO Tour Llif3", "Just Wanna Rock", "20 Min", "The Way Life Goes", "Money Longer", "That Way"] },
  { name: "Lil Baby", genre: "Trap", titles: ["Drip Too Hard", "The Bigger Picture", "Woah", "Sum 2 Prove", "Pure Cocaine", "Emotionally Scarred"] },
  { name: "21 Savage", genre: "Trap", titles: ["a lot", "redrum", "Bank Account", "rockstar", "Runnin", "Many Men"] },
  { name: "Drake", genre: "Hip-Hop", titles: ["God's Plan", "One Dance", "Hotline Bling", "Nonstop", "Rich Flex", "Passionfruit"] },
  { name: "Kendrick Lamar", genre: "Hip-Hop", titles: ["HUMBLE.", "Not Like Us", "DNA.", "Alright", "Money Trees", "Swimming Pools"] },
  { name: "Kanye West", genre: "Hip-Hop", titles: ["Stronger", "Runaway", "Heartless", "Gold Digger", "POWER", "Flashing Lights"] },
  { name: "XXXTENTACION", genre: "Emo Rap", titles: ["SAD!", "Moonlight", "Jocelyn Flores", "Changes", "Look At Me!", "Revenge"] },
  { name: "Lil Peep", genre: "Emo Rap", titles: ["Star Shopping", "Awful Things", "Benz Truck", "The Brightside", "Save That Shit", "Witchblades"] },
  { name: "Trippie Redd", genre: "Emo Trap", titles: ["Love Scars", "Dark Knight Dummo", "Miss The Rage", "Topanga", "Wish", "Sailor Moon"] },
  { name: "Don Toliver", genre: "R&B / Trap", titles: ["No Idea", "After Party", "Cardigan", "Do It Right", "Love Me More", "Bandit"] },
  { name: "Gunna", genre: "Trap", titles: ["fukumean", "pushin P", "Sold Out Dates", "Lemonade", "One Call", "Hot"] },
  { name: "Young Thug", genre: "Trap", titles: ["Hot", "Stoner", "Best Friend", "Wyclef Jean", "Havana", "Relationship"] },
  { name: "NLE Choppa", genre: "Trap", titles: ["Shotta Flow", "Walk Em Down", "Slut Me Out", "Camelot", "Capo", "Beat It Up"] },
  { name: "Summrs", genre: "Rage / Opium", titles: [] },
  { name: "SoFaygo", genre: "Rage", titles: ["Knock Knock", "Mr Right Now", "Dazed", "Hollywood", "Fortune Cookie"] },
  { name: "Bladee", genre: "Cloud Rap", titles: ["Be Nice 2 Me", "Obedient", "Pink Moon", "Reality Surf", "Hotel Breakfast"] },
  { name: "The Weeknd", genre: "R&B / Pop", titles: ["Blinding Lights", "Starboy", "Save Your Tears", "Die For You", "The Hills", "Can't Feel My Face"] },
  { name: "Tyler, The Creator", genre: "Hip-Hop", key: ["tyler"], titles: ["EARFQUAKE", "See You Again", "NEW MAGIC WAND", "Yonkers", "WUSYANAME", "SORRY NOT SORRY"] },
  { name: "A$AP Rocky", genre: "Hip-Hop", key: ["a ap rocky", "asap rocky"], titles: ["Praise the Lord", "Sundress", "Fashion Killa", "F**kin' Problems", "L$D", "Wild for the Night"] },
  { name: "Metro Boomin", genre: "Trap", titles: ["Creepin", "Superhero", "Too Many Nights", "Like That", "Am I Dreaming", "Calling"] },
  { name: "Central Cee", genre: "UK Drill", titles: ["Doja", "Sprinter", "BAND4BAND", "LET GO", "Obsessed With You", "Commitment Issues"] },
  { name: "Pop Smoke", genre: "Drill", titles: ["Dior", "For The Night", "Welcome To The Party", "What You Know Bout Love", "Mood Swings", "Gangstas"] },
  { name: "Ice Spice", genre: "Drill", titles: ["Munch", "In Ha Mood", "Deli", "Think U The Shit", "Gimmie A Light", "Princess Diana"] },
  { name: "Polo G", genre: "Melodic Rap", titles: ["Rapstar", "Pop Out", "Martin & Gina", "Go Stupid", "Heartless", "Hood Poet"] },
  { name: "Lil Tecca", genre: "Melodic Rap", titles: ["Ransom", "Love Me", "500lbs", "Dolphin", "Never Left", "Molly Hymn"] },
  { name: "Lil Durk", genre: "Drill", titles: ["All My Life", "Broadway Girls", "Hanging With Wolves", "Viral Moment", "Still Trappin", "3 Headed Goat"] },
  { name: "Big Baby Tape", genre: "RU Rap", key: ["big baby tape", "bbt"], titles: ["Gimme The Loot", "Dragonborn", "Kari", "Bandana", "Hutor"] },
  { name: "Kizaru", genre: "RU Rap", key: ["kizaru", "кизару"], titles: ["Money Long", "Bounce", "Sad", "Gold", "Hey Flow"] },
  { name: "Скриптонит", genre: "RU Rap", key: ["скриптонит", "scriptonite"], aliases: ["scriptonite", "skriptonit"], titles: ["Положение", "Это любовь", "Мультики", "Вечеринка", "Космос"] },
  { name: "Miyagi & Andy Panda", genre: "RU Rap", key: ["miyagi"], aliases: ["miyagi", "andy panda", "мияги"], titles: ["Minor", "Captain", "Utopia", "Kosandra", "Marmelad"] },
  { name: "OG Buda", genre: "RU Rap", key: ["og buda", "buda", "буда"], titles: [] },
  { name: "FACE", genre: "RU Rap", key: ["face"], titles: ["Гоша Рубчинский", "Бургер", "Юность", "Ремни"] },
  { name: "MORGENSHTERN", genre: "RU Rap", key: ["morgenshtern", "моргенштерн"], aliases: ["моргенштерн"], titles: ["Cadillac", "Новый Мерин", "Show", "Family", "Дуло"] },
];

const PER_ARTIST = 6;
const BAD = /(reaction|react|type beat|slowed|sped up|speed up|nightcore|remix|cover|karaoke|instrumental|8d|bass boosted|1 hour|10 hours|mix|playlist|compilation|interview|full album|tiktok|reverb|freestyle session|live at|behind the|documentary|shorts|#shorts|snippet|leak|prod\.)/i;

const norm = (s) =>
  s.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9а-яё]+/g, " ").replace(/\s+/g, " ").trim();
const slugify = (s) => norm(s).replace(/ /g, "-") || "artist";

function keysOf(a) {
  return (a.key ?? [norm(a.name)]).map(norm);
}

function clean(title, artist) {
  let t = title
    .replace(/\s*[\(\[][^\)\]]*(official|video|audio|lyric|visualizer|music video|hd|4k|explicit|clip)[^\)\]]*[\)\]]/gi, "")
    .replace(/\s*\|.*$/, "")
    .trim();
  const parts = t.split(/\s[-–—]\s/);
  if (parts.length > 1 && norm(parts[0]).includes(norm(artist).split(" ")[0])) t = parts.slice(1).join(" - ");
  return t.trim() || title;
}

async function pool(items, n, fn) {
  const out = new Array(items.length);
  let i = 0;
  await Promise.all(
    Array.from({ length: n }, async () => {
      while (i < items.length) {
        const idx = i++;
        try {
          out[idx] = await fn(items[idx], idx);
        } catch (e) {
          console.log("ERR", e?.message); out[idx] = null;
        }
      }
    }),
  );
  return out;
}

function score(r, a, keys) {
  const hay = norm(r.title + " " + r.channel);
  let s = 0;
  const ch = norm(r.channel);
  if (keys.some((k) => ch.includes(k))) s += 3;
  if (/official/i.test(r.title)) s += 2;
  if (/vevo|topic/i.test(r.channel)) s += 1;
  if (/lyric/i.test(r.title)) s -= 1;
  if (r.duration >= 130 && r.duration <= 300) s += 1;
  if (BAD.test(r.title)) s -= 6;
  return s;
}

async function pickFor(a, title) {
  const keys = keysOf(a);
  const q = `${a.name} ${title}`;
  const res = await searchYouTube(q, 12);
  const t0 = norm(title).split(" ")[0];
  const cands = res
    .filter((r) => r.duration >= 100 && r.duration <= 420)
    .filter((r) => {
      const hay = norm(r.title + " " + r.channel);
      return keys.some((k) => hay.includes(k)) && hay.includes(t0);
    })
    .map((r) => ({ r, s: score(r, a, keys) }))
    .filter((x) => x.s > -3)
    .sort((x, y) => y.s - x.s);
  for (const c of cands.slice(0, 3)) if (await isEmbeddable(c.r.ytId)) return c.r;
  return null;
}

async function fillFor(a, have, need) {
  const keys = keysOf(a);
  const got = [];
  for (const q of [`${a.name} official music video`, `${a.name} official audio`, `${a.name} best songs`]) {
    if (got.length >= need) break;
    const res = await searchYouTube(q, 20);
    for (const r of res) {
      if (got.length >= need) break;
      if (have.has(r.ytId) || got.some((g) => g.ytId === r.ytId)) continue;
      if (r.duration < 100 || r.duration > 420) continue;
      const hay = norm(r.title + " " + r.channel);
      if (!keys.some((k) => hay.includes(k))) continue;
      if (BAD.test(r.title)) continue;
      if (!(await isEmbeddable(r.ytId))) continue;
      const t = clean(r.title, a.name);
      if (norm(t) === norm(a.name)) continue;
      // avoid near-duplicate titles
      if (got.some((g) => norm(g.cleanTitle) === norm(t)) ) continue;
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

const catalog = { artists: [], tracks: [] };
const seenYt = new Set();

const results = await pool(SRC, 6, async (a) => {
  const found = [];
  for (const t of a.titles) {
    const r = await pickFor(a, t);
    if (r && !found.some((f) => f.ytId === r.ytId)) found.push({ ...r, cleanTitle: t });
  }
  const have = new Set(found.map((f) => f.ytId));
  if (found.length < PER_ARTIST) {
    const extra = await fillFor(a, have, PER_ARTIST - found.length);
    found.push(...extra);
  }
  console.log(a.name, found.length, found.map((f) => f.cleanTitle).join(" | "));
  return { a, found };
});

for (const res of results) {
  if (!res || res.found.length === 0) continue;
  const { a, found } = res;
  const tracks = [];
  for (const f of found) {
    if (seenYt.has(f.ytId)) continue;
    seenYt.add(f.ytId);
    tracks.push({ ytId: f.ytId, title: f.cleanTitle, artist: a.name, duration: f.duration, cover: f.thumb, album: "" });
  }
  catalog.artists.push({ name: a.name, slug: slugify(a.name), genre: a.genre, aliases: a.aliases ?? [], image: "" });
  catalog.tracks.push(...tracks);
}

// Deezer enrichment (artist photo + square album covers)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
for (const art of catalog.artists) {
  const j = await deezer(`/search/artist?q=${encodeURIComponent(art.name.replace(/ & .*/, ""))}&limit=1`);
  art.image = j?.data?.[0]?.picture_big ?? "";
  await sleep(120);
}
let covered = 0;
for (const t of catalog.tracks) {
  const q = `artist:"${t.artist.replace(/ & .*/, "")}" track:"${t.title.replace(/"/g, "")}"`;
  const j = await deezer(`/search?q=${encodeURIComponent(q)}&limit=1`);
  const hit = j?.data?.[0];
  if (hit?.album?.cover_big) {
    t.cover = hit.album.cover_big;
    t.album = hit.album.title ?? "";
    covered++;
  }
  await sleep(110);
}
// fallback artist image -> first track cover
for (const art of catalog.artists) {
  if (!art.image) art.image = catalog.tracks.find((t) => t.artist === art.name)?.cover ?? "";
}
fs.mkdirSync("src/data", { recursive: true });
fs.writeFileSync("src/data/catalog.json", JSON.stringify(catalog));
console.log("DONE artists", catalog.artists.length, "tracks", catalog.tracks.length, "covers", covered);
