"use client";
import { useEffect, useRef } from "react";
import { useStore } from "@/lib/store";
import { getMusicLevels } from "@/lib/musicAnalysis";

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
 * Neon waveform outline. There is deliberately no wall-clock animation here: the shape is
 * stable between beats, while its amplitude and colour follow the actual audio energy.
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
      const dpr = Math.min(1.5, window.devicePixelRatio || 1);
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
      // The waveform is audio-driven; a paused card does not need a continuous repaint.
      if (now - last < (playing ? 50 : 300) || document.hidden) return;
      last = now;
      if (!width || !height) resize();
      if (!width || !height) return;

      const rootStyle = getComputedStyle(document.documentElement);
      const beat = clamp(Number(rootStyle.getPropertyValue("--beat")) || 0, 0, 1);
      const levels = getMusicLevels();
      const audioEnergy = levels ? clamp((levels.energy - 0.015) * 1.8, 0, 1) : 0;
      const energy = playing ? Math.max(beat, audioEnergy) : 0;
      const h1 = Number(rootStyle.getPropertyValue("--h")) || 315;
      const h2 = Number(rootStyle.getPropertyValue("--h2")) || 190;
      const hueA = h1 + energy * 18;
      const hueB = h2 + energy * 24;
      const hueMid = (h1 + h2) / 2 + energy * 18;
      const gradient = ctx.createLinearGradient(0, 0, width, height);
      gradient.addColorStop(0, hsla(hueA, 100, 66, 0.95));
      gradient.addColorStop(0.48, hsla(hueMid, 100, 62, 0.9));
      gradient.addColorStop(1, hsla(hueB, 100, 66, 0.95));

      ctx.clearRect(0, 0, width, height);
      const pad = compact ? 16 : 24;
      const w = width - pad * 2;
      const h = height - pad * 2;
      if (w <= 0 || h <= 0) return;
      const r = Math.max(0, Math.min(radius, w / 2, h / 2));

      // Soft neon base, with a brighter knock on each detected beat.
      ctx.save();
      ctx.lineJoin = "round";
      ctx.lineCap = "round";
      ctx.strokeStyle = gradient;
      ctx.shadowColor = hsla(hueA, 100, 60, 0.8);
      ctx.shadowBlur = (compact ? 10 : 14) + energy * (compact ? 18 : 28);
      ctx.globalAlpha = 0.6 + energy * 0.35;
      ctx.lineWidth = 1.8 + energy * 3;
      roundedRect(ctx, pad, pad, w, h, r);
      ctx.stroke();
      ctx.restore();

      // Static dashed stripes; only the beat changes their offset, never free-running time.
      ctx.save();
      ctx.strokeStyle = gradient;
      ctx.lineWidth = compact ? 1.5 : 2;
      ctx.globalAlpha = 0.4 + energy * 0.45;
      ctx.setLineDash([3 + energy * 4, 9]);
      ctx.lineDashOffset = -beat * 10;
      roundedRect(ctx, pad, pad, w, h, r);
      ctx.stroke();
      ctx.setLineDash([16 + energy * 8, 12]);
      ctx.lineDashOffset = beat * 7;
      ctx.globalAlpha = 0.25 + energy * 0.35;
      roundedRect(ctx, pad + 4, pad + 4, Math.max(1, w - 8), Math.max(1, h - 8), Math.max(0, r - 4));
      ctx.stroke();
      ctx.restore();

      const bandAt = (p: number) => {
        if (!levels?.bands.length) return 0.22 + 0.12 * Math.sin(p * Math.PI * 6);
        const index = Math.min(levels.bands.length - 1, Math.floor(p * levels.bands.length));
        return levels.bands[index] ?? 0.2;
      };

      // The waveform has a fixed shape; audio bands and beat energy move its peaks.
      const drawWave = (edge: "top" | "right" | "bottom" | "left") => {
        const horizontal = edge === "top" || edge === "bottom";
        const count = compact ? 28 : 64;
        const start = pad + r;
        const end = (horizontal ? pad + w : pad + h) - r;
        const outward = edge === "top" || edge === "left" ? -1 : 1;
        ctx.save();
        ctx.beginPath();
        for (let i = 0; i <= count; i++) {
          const p = i / count;
          const along = start + (end - start) * p;
          const wave = Math.sin(p * Math.PI * 8) * (1.1 + energy * 4.5)
            + (bandAt(p) - 0.2) * energy * (compact ? 18 : 28);
          const offset = outward * wave;
          const x = horizontal ? along : (edge === "left" ? pad : pad + w) + offset;
          const y = horizontal ? (edge === "top" ? pad : pad + h) + offset : along;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = gradient;
        ctx.lineWidth = 1.5 + energy * 2;
        ctx.globalAlpha = 0.42 + energy * 0.5;
        ctx.shadowColor = hsla(hueB, 100, 65, 0.8);
        ctx.shadowBlur = 9 + energy * 20;
        ctx.stroke();
        ctx.restore();
      };
      (["top", "right", "bottom", "left"] as const).forEach(drawWave);

      // Equalizer-like stripes on the horizontal edges, driven only by audio/beat energy.
      const drawStripes = (edge: "top" | "bottom") => {
        const count = compact ? 20 : 36;
        const start = pad + r;
        const end = pad + w - r;
        const outward = edge === "top" ? -1 : 1;
        ctx.save();
        ctx.strokeStyle = gradient;
        ctx.lineWidth = compact ? 1.8 : 2.2;
        ctx.lineCap = "round";
        ctx.globalAlpha = 0.35 + energy * 0.55;
        ctx.shadowColor = hsla(hueA, 100, 65, 0.75);
        ctx.shadowBlur = 7 + energy * 16;
        for (let i = 0; i < count; i++) {
          const p = (i + 0.5) / count;
          const length = 2 + energy * (6 + bandAt(p) * (compact ? 14 : 24));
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
