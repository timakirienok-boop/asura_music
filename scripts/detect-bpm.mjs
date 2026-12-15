// Detects the REAL tempo of every catalog track and stores it as `bpm` in catalog.json.
// Source audio: the free 30s Deezer preview (same search already used for covers).
// Method: ffmpeg decodes the preview to mono PCM -> onset envelope (energy flux) ->
// autocorrelation over 55–180 BPM. Octave errors (x2 / /2) still land on the beat,
// which is all the player's beat-synced glow/notes need.
// Run: node scripts/detect-bpm.mjs [--force] [--limit N]
import fs from "node:fs";
import { spawn } from "node:child_process";

const FORCE = process.argv.includes("--force");
const limitArg = process.argv.indexOf("--limit");
const LIMIT = limitArg > -1 ? Number(process.argv[limitArg + 1]) : Infinity;

async function deezer(path) {
  for (let k = 0; k < 3; k++) {
    try {
      const r = await fetch("https://api.deezer.com" + path, { signal: AbortSignal.timeout(8000) });
      const j = await r.json();
      if (j?.error?.code === 4) {
        await new Promise((r) => setTimeout(r, 1200));
        continue;
      }
      return j;
    } catch {}
  }
  return null;
}

function decodePreview(url) {
  return new Promise((resolve) => {
    const ff = spawn("ffmpeg", ["-v", "error", "-i", url, "-f", "f32le", "-ac", "1", "-ar", "22050", "-t", "29", "pipe:1"]);
    const chunks = [];
    let size = 0;
    ff.stdout.on("data", (c) => {
      chunks.push(c);
      size += c.length;
      if (size > 22050 * 4 * 31) ff.kill();
    });
    ff.on("error", () => resolve(null));
    ff.on("close", () => {
      if (size < 22050 * 4 * 5) return resolve(null);
      const buf = Buffer.concat(chunks);
      resolve(new Float32Array(buf.buffer, buf.byteOffset, Math.floor(buf.length / 4)));
    });
    setTimeout(() => {
      try { ff.kill(); } catch {}
      resolve(null);
    }, 25000);
  });
}

/** Onset-envelope autocorrelation tempo estimate, or null. */
export function detectBpm(pcm, sr = 22050) {
  const hop = 256;
  const frames = Math.floor(pcm.length / hop);
  if (frames < 400) return null;
  const onset = new Float32Array(frames);
  let prevE = 0;
  for (let f = 0; f < frames; f++) {
    let e = 0;
    const off = f * hop;
    for (let i = 0; i < hop; i += 2) {
      const v = pcm[off + i];
      e += v * v;
    }
    onset[f] = Math.max(0, e - prevE);
    prevE = e;
  }
  // normalise + remove slow trend
  let mean = 0;
  for (const v of onset) mean += v;
  mean /= frames;
  for (let i = 0; i < frames; i++) onset[i] = Math.max(0, onset[i] - mean * 0.7);

  const fps = sr / hop;
  const minLag = Math.floor((60 / 180) * fps);
  const maxLag = Math.ceil((60 / 55) * fps);
  let bestLag = -1;
  let bestScore = -1;
  const scores = [];
  for (let lag = minLag; lag <= maxLag; lag++) {
    let s = 0;
    let n = 0;
    for (let i = lag; i < frames; i += 1) {
      s += onset[i] * onset[i - lag];
      n++;
    }
    s /= n;
    // mild preference for the 75–150 BPM heartland, where almost all of this catalogue lives
    const bpmAtLag = (60 * fps) / lag;
    const weight = bpmAtLag >= 75 && bpmAtLag <= 150 ? 1.12 : 1;
    scores.push([lag, s * weight]);
    if (s * weight > bestScore) {
      bestScore = s * weight;
      bestLag = lag;
    }
  }
  if (bestLag < 0 || bestScore <= 0) return null;
  // prefer a clean half/double if it scores within 88% (avoids jittery double-time picks)
  for (const mult of [2, 0.5]) {
    const alt = Math.round(bestLag * mult);
    const hit = scores.find(([l]) => l === alt);
    if (hit && hit[1] > bestScore * 0.88) {
      const altBpm = (60 * fps) / alt;
      if (altBpm >= 60 && altBpm <= 170 && mult === 2) {
        // double lag = half tempo; only take it if the base tempo was very fast
        if ((60 * fps) / bestLag > 150) bestLag = alt;
      }
    }
  }
  const bpm = Math.round((60 * fps) / bestLag);
  return bpm >= 55 && bpm <= 180 ? bpm : null;
}

const catalog = JSON.parse(fs.readFileSync("src/data/catalog.json", "utf8"));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let done = 0;
let found = 0;

for (const t of catalog.tracks) {
  if (done >= LIMIT) break;
  if (t.bpm && !FORCE) continue;
  done++;
  const artist = t.artist.replace(/ & .*/, "").replace(/"/g, "");
  const q = `artist:"${artist}" track:"${t.title.replace(/"/g, "")}"`;
  let j = await deezer(`/search?q=${encodeURIComponent(q)}&limit=1`);
  let hit = j?.data?.[0];
  if (!hit?.preview) {
    j = await deezer(`/search?q=${encodeURIComponent(`${artist} ${t.title}`)}&limit=1`);
    hit = j?.data?.[0];
  }
  if (!hit?.preview) {
    console.log("NO PREVIEW", t.artist, "-", t.title);
    continue;
  }
  // Deezer's own analysed bpm wins when present; the preview detector fills the gaps
  let bpm = null;
  const tr = await deezer(`/track/${hit.id}`);
  if (tr?.bpm) {
    bpm = Number(tr.bpm);
    while (bpm > 165) bpm /= 2;
    while (bpm < 60) bpm *= 2;
    bpm = Math.round(bpm);
  } else {
    const pcm = await decodePreview(hit.preview);
    if (pcm) bpm = detectBpm(pcm);
  }
  if (bpm) {
    t.bpm = bpm;
    found++;
    console.log("BPM", String(bpm).padStart(3), t.artist, "-", t.title);
  } else {
    console.log("NO BPM   ", t.artist, "-", t.title);
  }
  await sleep(90);
  if (done % 40 === 0) fs.writeFileSync("src/data/catalog.json", JSON.stringify(catalog));
}
fs.writeFileSync("src/data/catalog.json", JSON.stringify(catalog));
console.log(`DONE checked ${done}, bpm found ${found}, total with bpm ${catalog.tracks.filter((t) => t.bpm).length}/${catalog.tracks.length}`);
