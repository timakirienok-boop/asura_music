"use client";

const ID = "aura-keepalive";

/** 2 s of an inaudible 440 Hz tone (about -69 dBFS) as a WAV blob URL. */
function quietToneUrl(): string {
  const rate = 8000;
  const n = rate * 2;
  const buf = new ArrayBuffer(44 + n * 2);
  const v = new DataView(buf);
  const str = (o: number, s: string) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  str(0, "RIFF");
  v.setUint32(4, 36 + n * 2, true);
  str(8, "WAVE");
  str(12, "fmt ");
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true); // PCM
  v.setUint16(22, 1, true); // mono
  v.setUint32(24, rate, true);
  v.setUint32(28, rate * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  str(36, "data");
  v.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) v.setInt16(44 + i * 2, Math.round(Math.sin((2 * Math.PI * 440 * i) / rate) * 12), true);
  return URL.createObjectURL(new Blob([buf], { type: "audio/wav" }));
}

/**
 * Hidden, near-silent <audio> that plays while music plays. It gives the page its own
 * audio session, so the browser keeps the tab alive in the background (phone locked /
 * another app in front) and the OS shows our Media Session controls on the lock screen.
 */
export function mountKeepAlive(): () => void {
  if (document.getElementById(ID)) return () => {};
  const el = document.createElement("audio");
  el.id = ID;
  el.loop = true;
  el.preload = "auto";
  el.setAttribute("playsinline", "");
  el.style.display = "none";
  el.src = quietToneUrl();
  document.body.appendChild(el);
  return () => {
    el.pause();
    el.remove();
  };
}

/** Must also be called from a user gesture (play / pause click) — browsers block audio outside one. */
export function keepAlive(on: boolean) {
  const el = document.getElementById(ID) as HTMLAudioElement | null;
  if (!el) return;
  if (on) {
    if (el.paused) el.play().catch(() => {});
  } else if (!el.paused) el.pause();
}
