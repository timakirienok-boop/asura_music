"use client";
import { useEffect, useRef } from "react";
import { useStore } from "@/lib/store";
import { getAudioLevels } from "@/lib/equalizer";

type MusicBorderProps = {
  radius?: number;
  compact?: boolean;
};

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const hsla = (hue: number, saturation: number, lightness: number, alpha: number) =>
  `hsla(${((hue % 360) + 360) % 360}, ${saturation}%, ${lightness}%, ${alpha})`;

function roundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
) {
  const r = Math.max(0, Math.min(radius, width / 2, height / 2));
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + width - r, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + r);
  ctx.lineTo(x + width, y + height - r);
  ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  ctx.lineTo(x + r, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

/**
 * A neon, music-reactive outline. The canvas lives outside the glass surface so it never
 * covers the artwork, controls, or text. When a capturable audio graph exists its spectrum
 * drives the peaks; otherwise the existing BPM beat drives the same animation.
 */
export default function MusicBorder({ radius = 22, compact = false }: MusicBorderProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const trackId = useStore((s) => s.current?.ytId);
  const playing = useStore((s) => s.playing);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    let frame = 0;
    let last = 0;
    let width = 0;
    let height = 0;
    let observer: ResizeObserver | null = null;

    const resize = () => {
      const nextWidth = canvas.clientWidth;
      const nextHeight = canvas.clientHeight;
      if (!nextWidth || !nextHeight) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      width = nextWidth;
      height = nextHeight;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    if (typeof ResizeObserver !== "undefined") {
      observer = new ResizeObserver(resize);
      observer.observe(canvas);
    } else {
      window.addEventListener("resize", resize);
    }

    const draw = (now: number) => {
      frame = requestAnimationFrame(draw);
      // Two canvases are enough at ~30 fps; this keeps phones cool during long sessions.
      if (now - last < 32) return;
      last = now;
      if (!width || !height) resize();
      if (!width || !height) return;

      const rootStyle = getComputedStyle(document.documentElement);
      const beat = clamp(Number(rootStyle.getPropertyValue("--beat")) || 0, 0, 1);
      const levels = getAudioLevels();
      const energy = playing ? Math.max(beat, levels?.energy ?? 0) : 0;
      const time = playing ? now / 1000 : 0;
      // Keep the reference palette pink → violet → cyan, while slowly shifting hue
      // and letting the beat push it brighter instead of following the cover's orange hues.
      const hueA = 315 + Math.sin(time * 0.4) * 16 + energy * 18;
      const hueB = 190 + Math.sin(time * 0.3 + 1) * 16 + energy * 24;
      const hueMid = 265 + Math.sin(time * 0.35 + 2) * 14 + energy * 18;
      const gradient = ctx.createLinearGradient(0, 0, width, height);
      gradient.addColorStop(0, hsla(hueA, 100, 66, 0.95));
      gradient.addColorStop(0.48, hsla(hueMid, 100, 62, 0.9));
      gradient.addColorStop(1, hsla(hueB, 100, 66, 0.95));

      ctx.clearRect(0, 0, width, height);
      const pad = compact ? 12 : 18;
      const w = width - pad * 2;
      const h = height - pad * 2;
      if (w <= 0 || h <= 0) return;
      const r = Math.max(0, Math.min(radius, w / 2, h / 2));

      // Soft neon base, with a brighter knock on each beat.
      ctx.save();
      ctx.lineJoin = "round";
      ctx.lineCap = "round";
      ctx.strokeStyle = gradient;
      ctx.shadowColor = hsla(hueA, 100, 60, 0.8);
      ctx.shadowBlur = (compact ? 8 : 12) + energy * (compact ? 14 : 24);
      ctx.globalAlpha = 0.55 + energy * 0.35;
      ctx.lineWidth = 1.2 + energy * 2.2;
      roundedRect(ctx, pad, pad, w, h, r);
      ctx.stroke();
      ctx.restore();

      // Two counter-moving dashed strokes make the outline feel like moving stripes.
      ctx.save();
      ctx.strokeStyle = gradient;
      ctx.lineWidth = compact ? 1.2 : 1.6;
      ctx.globalAlpha = 0.35 + energy * 0.45;
      ctx.setLineDash([2 + energy * 3, Math.max(4, 9 - energy * 2)]);
      ctx.lineDashOffset = -time * (compact ? 24 : 36);
      roundedRect(ctx, pad, pad, w, h, r);
      ctx.stroke();
      ctx.setLineDash([14 + energy * 8, 12]);
      ctx.lineDashOffset = time * 28;
      ctx.globalAlpha = 0.22 + energy * 0.35;
      roundedRect(ctx, pad + 3, pad + 3, Math.max(1, w - 6), Math.max(1, h - 6), Math.max(0, r - 3));
      ctx.stroke();
      ctx.restore();

      const bandAt = (p: number) => {
        if (!levels?.bands.length) return 0.2;
        const index = Math.min(levels.bands.length - 1, Math.floor(p * levels.bands.length));
        return levels.bands[index] ?? 0.2;
      };

      // A different phase on each side gives a continuous waveform around the frame.
      const drawWave = (edge: "top" | "right" | "bottom" | "left") => {
        const horizontal = edge === "top" || edge === "bottom";
        const count = compact ? 24 : 56;
        const start = pad + r;
        const end = (horizontal ? pad + w : pad + h) - r;
        const outward = edge === "top" || edge === "left" ? -1 : 1;
        ctx.save();
        ctx.beginPath();
        for (let i = 0; i <= count; i++) {
          const p = i / count;
          const along = start + (end - start) * p;
          const wave = Math.sin(p * Math.PI * 10 + time * 5) * (0.7 + energy * 2.2)
            + (bandAt(p) - 0.2) * energy * (compact ? 9 : 14);
          const offset = outward * wave;
          const x = horizontal ? along : (edge === "left" ? pad : pad + w) + offset;
          const y = horizontal ? (edge === "top" ? pad : pad + h) + offset : along;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = gradient;
        ctx.lineWidth = (compact ? 1 : 1.25) + energy * 1.2;
        ctx.globalAlpha = 0.3 + energy * 0.55;
        ctx.shadowColor = hsla(hueB, 100, 65, 0.75);
        ctx.shadowBlur = 6 + energy * 14;
        ctx.stroke();
        ctx.restore();
      };
      (["top", "right", "bottom", "left"] as const).forEach(drawWave);

      // Short equalizer-like stripes on the horizontal edges make the beat pop out.
      const drawStripes = (edge: "top" | "bottom") => {
        const count = compact ? 18 : 30;
        const start = pad + r;
        const end = pad + w - r;
        const outward = edge === "top" ? -1 : 1;
        ctx.save();
        ctx.strokeStyle = gradient;
        ctx.lineWidth = compact ? 1.4 : 1.8;
        ctx.lineCap = "round";
        ctx.globalAlpha = 0.25 + energy * 0.55;
        ctx.shadowColor = hsla(hueA, 100, 65, 0.7);
        ctx.shadowBlur = 5 + energy * 12;
        for (let i = 0; i < count; i++) {
          const p = (i + 0.5) / count;
          const length = (1 + energy * (4 + bandAt(p) * (compact ? 10 : 16)))
            * (0.8 + 0.2 * Math.sin(time * 6 + i));
          const x = start + (end - start) * p;
          const y = edge === "top" ? pad : pad + h;
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(x, y + outward * length);
          ctx.stroke();
        }
        ctx.restore();
      };
      drawStripes("top");
      drawStripes("bottom");
    };

    frame = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(frame);
      observer?.disconnect();
      window.removeEventListener("resize", resize);
    };
  }, [trackId, playing, compact, radius]);

  return (
    <canvas
      ref={canvasRef}
      className={`music-border ${compact ? "music-border-compact" : ""}`}
      aria-hidden="true"
      data-music-border="true"
    />
  );
}
