// Points every catalogue track at its official upload: a music video from the artist's own
// channel when there is one, otherwise the official audio (Topic / "Official Audio"). The
// upload must be embeddable — if the official one is not, the best same-song re-upload is used
// (and if the current entry still plays, it is kept).
// Run: node scripts/official-catalog.mjs [--limit N] [--dry]
import fs from "node:fs";
import { searchYouTube } from "../src/lib/youtube.ts";
import { matchSong, isVideoUpload, norm } from "../src/lib/songmatch.ts";

const LIMIT = process.argv.includes("--limit") ? Number(process.argv[process.argv.indexOf("--limit") + 1]) : Infinity;
const DRY = process.argv.includes("--dry");
const PROGRESS = process.env.OFFICIAL_PROGRESS || "/tmp/official-progress.json";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Official channels that are not named after the artist (labels, old names).
const OFFICIAL = {
  "Lil Baby": ["lil baby official"],
  "Young Thug": ["young stoner life records"],
  "NLE Choppa": ["lyrical lemonade"],
  Bladee: ["drain gang"],
  "A$AP Rocky": ["asaprockyuptown"],
  Kizaru: ["haunted family"],
  "Miyagi & Andy Panda": ["hajime"],
  Скриптонит: ["skryptonite"],
  FACE: ["face official", "face music"],
  "Егор Крид": ["blackstartv"],
  MORGENSHTERN: ["morgenshtern official"],
  OBLADAET: ["kill me obladaet"],
  "FORTUNA 812": ["812legion"],
  MADK1D: ["villian and madk1d"],
  "Тёмный Принц": ["темный принц"],
  "Toxi$": ["toxis"],
  "Ken Carson": ["ken car on"],
  "Чёрный Принц": ["черный принц"],
};

const JUNK = /(reaction|react|playlist|compilation|interview|full album|1 hour|10 hours|tiktok|shorts|#shorts|текст|слова песни|скачать)/i;

function officialChannel(channel, artist) {
  // "<Artist> - Topic" is auto-generated from the official release — but only the artist's own
  const c = norm(channel).replace(/ topic$/, "").replace(/ vevo$/, "").replace(/ official$/, "").trim();
  const a = norm(artist);
  const aTok = a.split(" ").reduce((b, w) => (w.length >= 3 && w.length > b.length ? w : b), "");
  if (c === a || c === aTok || c.replace(/\s/g, "") === a.replace(/\s/g, "") || (OFFICIAL[artist] ?? []).includes(c)) return true;
  return false;
}

function isOfficial(r, artist) {
  if (officialChannel(r.channel, artist)) return true;
  // a label / collaborator channel counts when the upload itself is marked as the official one
  const aTok = norm(artist).split(" ").reduce((b, w) => (w.length >= 3 && w.length > b.length ? w : b), "");
  return !!aTok && norm(r.channel).includes(aTok) && /official|премьера|клип/i.test(r.title);
}

async function search(q) {
  for (let k = 0; k < 4; k++) {
    try {
      return await searchYouTube(q, 14);
    } catch {
      await sleep(1500 * (k + 1));
    }
  }
  return [];
}

/** Titles the old catalogue picked up from video names rather than from the song. */
function cleanTitle(t, artist) {
  return t
    .replace(/^[^"«]*["«]([^"»]+)["»].*$/, "$1") // "Lucki \"Believe The Hype\" Official Music Video Directed By…"
    .replace(/\s*\([^)]*(shot by|prod\.?\s*by|слив|итоги|directed|клип\s*\+)[^)]*\)\s*$/i, "")
    .replace(/\s+(prod\.?\s+by|official (music )?video).*$/i, "")
    .replace(new RegExp(`\\s+-\\s+${artist.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i"), "") // "One Dance (feat. …) - Drake"
    .trim();
}

/** The song name without its "(feat. …)" credit — that is what uploads are matched against. */
function songName(t) {
  return t.replace(/\s*\((?:feat|ft|featuring)\.?[^)]*\)\s*/gi, " ").replace(/\s+(?:feat|ft|featuring)\.?\s+.*$/i, "").trim() || t;
}

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36";

/** oEmbed with retries: 401/403/404 mean "cannot be embedded / gone", 429 and 5xx are just throttling. */
async function oembed(id) {
  for (let k = 0; k < 3; k++) {
    try {
      const r = await fetch(`https://www.youtube.com/oembed?url=${encodeURIComponent("https://www.youtube.com/watch?v=" + id)}&format=json`, {
        headers: { "User-Agent": UA },
        signal: AbortSignal.timeout(8000),
      });
      if (r.ok) {
        const j = await r.json();
        return { ok: true, title: String(j.title ?? ""), author: String(j.author_name ?? "") };
      }
      if (r.status === 400 || r.status === 401 || r.status === 403 || r.status === 404) return { ok: false, status: r.status };
    } catch {}
    await sleep(1200 * (k + 1));
  }
  return { ok: false, status: 0 };
}

// 0 = official clip, 1 = official audio, 3 = another upload of the same song, 9 = unknown / not the song
const score = (official, video, exact) => (exact ? (official ? (video ? 0 : 1) : 3) : 9);

/** Length of the song according to Deezer (only when the artist matches), else null. */
async function deezerDuration(artist, song) {
  const aTok = norm(artist).split(" ")[0] ?? "";
  for (let k = 0; k < 2; k++) {
    try {
      const q = `artist:"${artist.replace(/ & .*/, "").replace(/"/g, "")}" track:"${song.replace(/"/g, "")}"`;
      const r = await fetch("https://api.deezer.com/search?q=" + encodeURIComponent(q) + "&limit=3", { signal: AbortSignal.timeout(8000) });
      const j = await r.json();
      const hit = (j?.data ?? []).find((h) => norm(String(h.artist?.name ?? "")).includes(aTok) && norm(String(h.title ?? "")).startsWith(norm(song).split(" ")[0] ?? ""));
      if (hit?.duration) return Number(hit.duration);
    } catch {}
    await sleep(800);
  }
  return null;
}

async function decide(artist, title, cur) {
  const song = songName(title);
  const base = song.replace(/\s*\([^)]*\)\s*/g, " ").replace(/\s+/g, " ").trim() || song; // "Turbo (Majestic)"
  // "Song (feat. X)" is the same song only when it is the recording the catalogue already has
  // ("See You Again (feat. Kali Uchis)" yes, "Talk (feat. NLE Choppa)" — another track)
  const isSong = (uploadTitle, duration) => {
    for (const name of base === song ? [song] : [song, base]) {
      const m = matchSong(uploadTitle, artist, name);
      if (m === 2) return true;
      if (m === 1 && Math.abs(duration - cur.duration) <= 8) return true;
    }
    return false;
  };
  const ref = (await deezerDuration(artist, base)) ?? cur.duration;

  // what the catalogue currently points at
  const now = await oembed(cur.ytId);
  const curState = now.ok
    ? { exact: isSong(now.title, cur.duration), official: isOfficial({ channel: now.author, title: now.title }, artist), video: isVideoUpload(now.title, now.author) }
    : { exact: false, official: false, video: false };
  const curScore = now.ok ? score(curState.official, curState.video, curState.exact) : 9;

  const seen = new Set([cur.ytId]);
  const cands = [];
  const collect = (res) => {
    for (const r of res) {
      if (seen.has(r.ytId) || r.duration < 45 || r.duration > 600 || JUNK.test(r.title)) continue;
      seen.add(r.ytId);
      if (!isSong(r.title, r.duration)) continue;
      cands.push({ ...r, official: isOfficial(r, artist), video: isVideoUpload(r.title, r.channel) });
    }
  };
  collect(await search(`${artist} ${base}`));
  collect(await search(`${artist} ${base} official audio`));
  if (!cands.some((c) => c.official)) collect(await search(`${artist} ${base} official video`));

  // official first, then a clip, then the closest to the song's length
  const rank = (c) => (c.official ? 0 : 100) + (c.video ? 0 : 5) + Math.min(30, Math.abs(c.duration - ref) / 4);
  cands.sort((a, b) => rank(a) - rank(b));
  const top = cands.slice(0, 8);
  const info = await Promise.all(top.map((c) => oembed(c.ytId)));
  const i = info.findIndex((x) => x.ok);
  const pick = i >= 0 ? top[i] : null;

  const keep = (why) => ({ ytId: cur.ytId, hasClip: now.ok ? curState.video : cur.hasClip, official: now.ok && curState.official, why });
  if (!pick) return keep(now.ok ? "не нашлось лучше — оставлена текущая" : "ничего не встраивается — оставлена текущая");
  const pickScore = score(pick.official, pick.video, true);
  if (curScore <= pickScore) {
    const why = !now.ok
      ? "текущая версия больше не встраивается"
      : curScore === 0
        ? "уже официальный клип"
        : curScore === 1
          ? "уже официальное аудио"
          : "официальной версии нет — оставлена текущая";
    return keep(why);
  }
  // no official upload plays: a re-upload never replaces a current entry that is this very song
  if (!pick.official && curState.exact && now.ok) return keep("официальной версии нет — оставлена текущая");
  return {
    ytId: pick.ytId,
    duration: pick.duration,
    hasClip: pick.video,
    official: pick.official,
    channel: pick.channel,
    upload: pick.title,
    why: !now.ok ? "текущая версия больше не встраивается" : pick.official ? (pick.video ? "официальный клип" : "официальное аудио") : "официальной версии нет — перезалив",
  };
}

const path = "src/data/catalog.json";
const catalog = JSON.parse(fs.readFileSync(path, "utf8"));
const progress = fs.existsSync(PROGRESS) ? JSON.parse(fs.readFileSync(PROGRESS, "utf8")) : {};
const todo = catalog.tracks.filter((t) => !(t.artist + "|" + t.title in progress)).slice(0, LIMIT);
console.log(`в работе: ${todo.length} из ${catalog.tracks.length}`);

let done = 0;
let cursor = 0;
async function worker() {
  while (cursor < todo.length) {
    const t = todo[cursor++];
    const title = cleanTitle(t.title, t.artist);
    const d = await decide(t.artist, title, t);
    progress[t.artist + "|" + t.title] = { ...d, title };
    fs.writeFileSync(PROGRESS, JSON.stringify(progress));
    done++;
    const same = d.ytId === t.ytId;
    console.log(
      `${String(done).padStart(3)}/${todo.length} ${same ? "= " : "→ "}${t.artist} — ${title} | ${d.ytId} ${d.duration ?? t.duration}s ${d.hasClip === false ? "аудио" : d.hasClip ? "клип" : "?"} | ${d.channel ?? ""} | ${d.why}`,
    );
    await sleep(120);
  }
}
await Promise.all(Array.from({ length: 5 }, worker));

if (!DRY) {
  fs.copyFileSync(path, "/tmp/catalog.before-official.json");
  let changed = 0;
  let official = 0;
  let clips = 0;
  for (const t of catalog.tracks) {
    const d = progress[t.artist + "|" + t.title];
    if (!d) continue;
    if (d.title && d.title !== t.title) t.title = d.title;
    if (d.ytId !== t.ytId) {
      if (t.cover?.includes(t.ytId)) t.cover = `https://i.ytimg.com/vi/${d.ytId}/mqdefault.jpg`;
      t.ytId = d.ytId;
      changed++;
    }
    if (d.duration) t.duration = d.duration;
    if (typeof d.hasClip === "boolean") t.hasClip = d.hasClip;
    if (d.official) official++;
    if (t.hasClip) clips++;
  }
  // the same song twice (old search picked two uploads) — keep the first
  const first = new Set();
  const before = catalog.tracks.length;
  catalog.tracks = catalog.tracks.filter((t) => {
    const k = norm(t.artist) + "|" + norm(songName(t.title));
    if (first.has(k)) {
      console.log("дубль удалён:", t.artist, "—", t.title);
      return false;
    }
    first.add(k);
    return true;
  });
  console.log(`дублей удалено: ${before - catalog.tracks.length}`);
  fs.writeFileSync(path, JSON.stringify(catalog));
  console.log(`DONE: изменено ${changed}, официальных ${official}/${catalog.tracks.length}, с клипом ${clips}`);
}
