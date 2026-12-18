import type { Artist, Track } from "./types";

function normalize(value: string) {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9а-яё]+/g, " ")
    .trim();
}

function artistKeys(value: string) {
  return value.split(/[,;&]/).map(normalize).filter(Boolean);
}

/**
 * A local, infinite recommendation feed. It deliberately uses only the catalog and the
 * listener's own likes/current track; no private listening data leaves the browser.
 */
export function makeWave(
  catalog: Track[],
  likedTracks: Track[],
  current: Track | null,
  artists: Artist[],
  count = 36,
): Track[] {
  if (!catalog.length || count <= 0) return [];
  const likedIds = new Set(likedTracks.map((t) => t.ytId));
  const likedArtists = new Set(likedTracks.flatMap((t) => artistKeys(t.artist)));
  const genreByArtist = new Map<string, string>();
  for (const artist of artists) {
    for (const name of [artist.name, ...(artist.aliases ?? "").split(",")]) {
      const key = normalize(name);
      if (key) genreByArtist.set(key, artist.genre);
    }
  }
  const genreOf = (track: Track) => {
    for (const key of artistKeys(track.artist)) {
      const genre = genreByArtist.get(key);
      if (genre) return genre;
    }
    return "";
  };
  const currentArtists = new Set(current ? artistKeys(current.artist) : []);
  const currentGenre = current ? genreOf(current) : "";
  const likedGenres = new Set(
    likedTracks.map((t) => genreOf(t)).filter(Boolean),
  );

  const scored = catalog.map((track) => {
    const artist = normalize(track.artist);
    const keys = artistKeys(track.artist);
    const genre = genreOf(track);
    let score = Math.random() * 2.5;
    if (current && keys.some((key) => currentArtists.has(key))) score += 5;
    if (currentGenre && genre === currentGenre) score += 2.2;
    if (keys.some((key) => likedArtists.has(key))) score += 4.5;
    if (genre && likedGenres.has(genre)) score += 2;
    if (likedIds.has(track.ytId)) score += 0.8;
    if (current?.ytId === track.ytId) score -= 100;
    // A little artist diversity keeps the wave from becoming one long artist block.
    score += Math.random() * 0.8;
    return { track, score };
  });

  scored.sort((a, b) => b.score - a.score);
  const result: Track[] = [];
  const usedArtists = new Map<string, number>();
  // First pass: favor variety, then fill with the remaining recommendations.
  for (const { track } of scored) {
    const artist = normalize(track.artist);
    if ((usedArtists.get(artist) ?? 0) >= 2 && result.length < count * 0.75) continue;
    result.push(track);
    usedArtists.set(artist, (usedArtists.get(artist) ?? 0) + 1);
    if (result.length >= count) return result;
  }
  for (const { track } of scored) {
    if (!result.some((x) => x.ytId === track.ytId)) result.push(track);
    if (result.length >= count) break;
  }
  return result;
}
