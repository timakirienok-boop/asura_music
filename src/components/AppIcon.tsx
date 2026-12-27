"use client";
import { useEffect } from "react";
import { useStore } from "@/lib/store";
import { paletteFor } from "@/lib/color";

const SIZE = 128;
const INSET = 6;

function squircle(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, r: number) {
  const rad = Math.min(r, s / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + s - rad, y);
  ctx.quadraticCurveTo(x + s, y, x + s, y + rad);
  ctx.lineTo(x + s, y + s - rad);
  ctx.quadraticCurveTo(x + s, y + s, x + s - rad, y + s);
  ctx.lineTo(x + rad, y + s);
  ctx.quadraticCurveTo(x, y + s, x, y + s - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

const hueOf = (name: string, fallback: number) => {
  const v = Number(getComputedStyle(document.documentElement).getPropertyValue(name));
  return Number.isFinite(v) && v > 0 ? v : fallback;
};

/**
 * "Even the Dock sings": the tab icon becomes the album cover with a ring that breathes with
 * the music — the web counterpart of the reference app's living Dock icon.
 */
export default function AppIcon() {
  const trackId = useStore((s) => s.current?.ytId);
  const cover = useStore((s) => s.current?.cover);
  const artist = useStore((s) => s.current?.artist);

  useEffect(() => {
    if (!trackId) return;
    const link = document.createElement("link");
    link.rel = "icon";
    link.type = "image/png";
    link.dataset.auraIcon = "true";
    document.head.appendChild(link);

    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = SIZE;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const pal = paletteFor(artist || trackId);
    let artwork: HTMLImageElement | null = null;
    let energy = 0;
    let frame = 0;
    let last = 0;
    let live = true;

    const paint = (pulse: number) => {
      if (!live) return;
      const h = hueOf("--h", pal.h);
      const h2 = hueOf("--h2", pal.h2);
      ctx.clearRect(0, 0, SIZE, SIZE);

      // glass plate: the artwork itself, or the track's accent gradient while it loads
      ctx.save();
      squircle(ctx, INSET, INSET, SIZE - INSET * 2, 26);
      ctx.clip();
      const bg = ctx.createLinearGradient(0, 0, SIZE, SIZE);
      bg.addColorStop(0, `hsl(${h} 92% 48%)`);
      bg.addColorStop(1, `hsl(${h2} 88% 26%)`);
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, SIZE, SIZE);
      if (artwork) ctx.drawImage(artwork, INSET, INSET, SIZE - INSET * 2, SIZE - INSET * 2);
      // a soft inner shadow keeps the cover from looking pasted on
      ctx.fillStyle = "rgba(0,0,0,0.18)";
      ctx.fillRect(0, 0, SIZE, SIZE);
      ctx.restore();

      // the ring that beats
      ctx.save();
      ctx.strokeStyle = `hsla(${h}, 100%, ${78 + pulse * 12}%, ${0.35 + pulse * 0.55})`;
      ctx.lineWidth = 3 + pulse * 3;
      ctx.shadowColor = `hsla(${h2}, 100%, 62%, ${0.4 + pulse * 0.5})`;
      ctx.shadowBlur = 8 + pulse * 14;
      squircle(ctx, INSET + 1.5, INSET + 1.5, SIZE - (INSET + 1.5) * 2, 24.5);
      ctx.stroke();
      ctx.restore();

      link.href = canvas.toDataURL("image/png");
    };

    if (cover) {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => {
        artwork = img;
        paint(energy);
      };
      img.src = `/api/cover?u=${encodeURIComponent(cover)}`;
    }
    paint(0);

    const loop = (now: number) => {
      frame = requestAnimationFrame(loop);
      if (!live || document.hidden) return;
      if (now - last < 110) return; // ~9 fps is plenty for a 128 px icon
      last = now;
      if (!useStore.getState().playing) {
        if (energy !== 0) {
          energy = 0;
          paint(0);
        }
        return;
      }
      const beat = Number(getComputedStyle(document.documentElement).getPropertyValue("--beat")) || 0;
      energy += (Math.min(1, Math.max(0, beat)) - energy) * 0.55;
      paint(energy);
    };
    frame = requestAnimationFrame(loop);

    return () => {
      live = false;
      cancelAnimationFrame(frame);
      link.remove();
    };
  }, [trackId, cover, artist]);

  return null;
}
