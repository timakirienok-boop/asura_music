export type Track = {
  id?: number;
  ytId: string;
  title: string;
  artist: string;
  album: string;
  cover: string;
  duration: number;
  source: string;
  /** false = no music video for this track (audio/Topic version) — player runs in cover mode */
  hasClip?: boolean;
  /** real tempo detected from the track's audio (Deezer preview analysis) — drives the beat-synced glow/notes */
  bpm?: number;
  /** id of the original SoundCloud track (imports from SoundCloud) */
  scId?: string;
};

export type Artist = {
  id: number;
  name: string;
  slug: string;
  genre: string;
  image: string;
  aliases: string;
};

export type Playlist = { id: number; name: string; cover: string; platform: string; count: number };
export type User = { id: number; email: string; name: string };

export function hueFor(s: string) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 360;
  return h;
}

export function fmtTime(sec: number) {
  if (!isFinite(sec) || sec < 0) sec = 0;
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}
