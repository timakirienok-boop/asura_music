"use client";
import { useEffect, useRef } from "react";
import { useStore } from "@/lib/store";
import { getAudioLevels } from "@/lib/equalizer";

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const hsla = (hue: number, alpha: number) => `hsla(${((hue % 360) + 360) % 360}, 100%, 65%, ${alpha})`;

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

/** A moving neon segment around the viewport, with track colours and a small beat jump. */
export default function StageBorder() {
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

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      const dpr = Math.min(1.5, window.devicePixelRatio || 1);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener("resize", resize);

    const draw = (now: number) => {
      frame = requestAnimationFrame(draw);
      // Paused or hidden: the frame fades out with the edge light, so there is nothing to paint —
      // the loop keeps its hands off the CPU until the music is back.
      if (!playing || document.hidden || now - last < 45) return;
      last = now;
      if (!width || !height) resize();
      const rootStyle = getComputedStyle(document.documentElement);
      const beat = clamp(Number(rootStyle.getPropertyValue("--beat")) || 0, 0, 1);
      const levels = getAudioLevels();
      const audioEnergy = levels ? clamp((levels.energy - 0.015) * 1.8, 0, 1) : 0;
      const energy = playing ? Math.max(beat, audioEnergy) : 0;
      const h = Number(rootStyle.getPropertyValue("--h")) || 330;
      const h2 = Number(rootStyle.getPropertyValue("--h2")) || 20;
      const hueShift = energy * 24;
      const gradient = ctx.createLinearGradient(0, 0, width, height);
      gradient.addColorStop(0, hsla(h + hueShift, 0.95));
      gradient.addColorStop(0.5, hsla(h2 + hueShift, 0.9));
      gradient.addColorStop(1, hsla(h + 180 + hueShift, 0.95));

      ctx.clearRect(0, 0, width, height);
      // A smaller inset on the beat makes the whole frame kick outwards slightly.
      const pad = 12 - beat * 4;
      const w = width - pad * 2;
      const hgt = height - pad * 2;
      if (w <= 0 || hgt <= 0) return;
      const radius = 18 + beat * 5;

      ctx.save();
      ctx.lineJoin = "round";
      ctx.strokeStyle = gradient;
      ctx.globalAlpha = 0.3 + energy * 0.35;
      ctx.lineWidth = 1.5 + energy * 2;
      ctx.shadowColor = hsla(h + hueShift, 0.65);
      ctx.shadowBlur = 10 + energy * 22;
      roundedRect(ctx, pad, pad, w, hgt, radius);
      ctx.stroke();
      ctx.restore();

      // One bright segment travels clockwise around the rounded rectangle. The gap is
      // based on the perimeter so this is a moving highlight, not a static dashed frame.
      const time = playing ? now / 1000 : 0;
      const perimeter = 2 * (w + hgt) - 8 * radius + 2 * Math.PI * radius;
      const dashLength = Math.min(150 + energy * 70, perimeter * 0.24);
      ctx.save();
      ctx.lineJoin = "round";
      ctx.lineCap = "round";
      ctx.strokeStyle = gradient;
      ctx.globalAlpha = 0.72 + energy * 0.28;
      ctx.lineWidth = 3 + energy * 3;
      ctx.setLineDash([dashLength, perimeter]);
      ctx.lineDashOffset = -time * 145;
      ctx.shadowColor = hsla(h2 + hueShift, 0.8);
      ctx.shadowBlur = 14 + energy * 28;
      roundedRect(ctx, pad, pad, w, hgt, radius);
      ctx.stroke();
      ctx.restore();
    };

    frame = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", resize);
    };
  }, [trackId, playing]);

  return <canvas ref={canvasRef} className="stage-border" aria-hidden="true" data-stage-border="true" />;
}
