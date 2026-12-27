"use client";
import { useEffect, useRef } from "react";
import { useStore } from "@/lib/store";
import { getAudioLevels } from "@/lib/equalizer";

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

type Spark = { t: number; off: number; size: number; phase: number; speed: number };

/**
 * The edge light of the reference player: a warm bloom that hugs all four edges of the
 * screen, a hairline of light travelling around the frame and a band of tiny sparkles
 * along the border that twinkle with the beat. Colours come from the album art.
 */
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
    let sparks: Spark[] = [];
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const seed = () => {
      // sparkles live in a narrow band along the perimeter, denser than the wallpaper
      const count = Math.round((width + height) / (reduced ? 22 : 9));
      sparks = Array.from({ length: count }, () => ({
        t: Math.random(),
        off: 2 + Math.random() * 16,
        size: 0.6 + Math.random() * 1.5,
        phase: Math.random() * Math.PI * 2,
        speed: 0.6 + Math.random() * 1.8,
      }));
    };

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      const dpr = Math.min(1.5, window.devicePixelRatio || 1);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      seed();
    };
    resize();
    window.addEventListener("resize", resize);

    const draw = (now: number) => {
      frame = requestAnimationFrame(draw);
      // paused or hidden: the frame fades out with the edge light, so nothing to paint
      if (!playing || document.hidden || now - last < (reduced ? 200 : 45)) return;
      last = now;
      if (!width || !height) resize();

      const rootStyle = getComputedStyle(document.documentElement);
      const beat = clamp(Number(rootStyle.getPropertyValue("--beat")) || 0, 0, 1);
      const levels = getAudioLevels();
      const audio = levels ? clamp((levels.energy - 0.012) * 1.6, 0, 1) : 0;
      const energy = Math.max(beat, audio);
      const h = Number(rootStyle.getPropertyValue("--h")) || 330;
      const h2 = Number(rootStyle.getPropertyValue("--h2")) || 20;
      // warm bias: the lamp reads amber even when the artwork is cold
      const warm = (hue: number) => (hue * 0.55 + 32 * 0.45) % 360;

      ctx.clearRect(0, 0, width, height);

      // ---- bloom: one soft gradient per edge, breathing with the kick ----
      const reach = 74 + energy * 76;
      const alpha = 0.3 + energy * 0.34;
      const band = (x0: number, y0: number, x1: number, y1: number, hue: number) => {
        const g = ctx.createLinearGradient(x0, y0, x1, y1);
        g.addColorStop(0, `hsla(${warm(hue)}, 100%, 58%, ${alpha})`);
        g.addColorStop(0.45, `hsla(${warm(hue)}, 100%, 55%, ${alpha * 0.3})`);
        g.addColorStop(1, "hsla(0, 0%, 0%, 0)");
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, width, height);
      };
      band(0, 0, reach, 0, h2); // left
      band(width, 0, width - reach, 0, h); // right
      band(0, 0, 0, reach, h); // top
      band(0, height, 0, height - reach, h2); // bottom

      // ---- hairline: a fine line right at the border with a travelling highlight ----
      const pad = 3;
      ctx.save();
      ctx.lineWidth = 1.4 + energy * 1.8;
      ctx.strokeStyle = `hsla(${warm(h)}, 100%, 78%, ${0.32 + energy * 0.5})`;
      ctx.shadowColor = `hsla(${warm(h2)}, 100%, 62%, ${0.5 + energy * 0.5})`;
      ctx.shadowBlur = 14 + energy * 26;
      ctx.strokeRect(pad, pad, width - pad * 2, height - pad * 2);
      ctx.restore();

      // ---- sparkles along the frame ----
      const time = now / 1000;
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      const perimeter = 2 * (width + height);
      for (const s of sparks) {
        const twinkle = 0.25 + 0.75 * Math.abs(Math.sin(time * s.speed + s.phase));
        const a = twinkle * (0.45 + energy * 0.45);
        if (a < 0.06) continue;
        let x = 0;
        let y = 0;
        const p = s.t * perimeter;
        if (p < width) {
          x = p;
          y = s.off;
        } else if (p < width + height) {
          x = width - s.off;
          y = p - width;
        } else if (p < width * 2 + height) {
          x = width - (p - width - height);
          y = height - s.off;
        } else {
          x = s.off;
          y = height - (p - width * 2 - height);
        }
        const size = s.size * (1 + energy * 0.7);
        ctx.fillStyle = `hsla(${warm(h2)}, 100%, 86%, ${a})`;
        ctx.beginPath();
        ctx.arc(x, y, size, 0, Math.PI * 2);
        ctx.fill();
        if (size > 1.5) {
          ctx.fillStyle = `hsla(${warm(h)}, 100%, 92%, ${a * 0.4})`;
          ctx.beginPath();
          ctx.arc(x, y, size * 2.6, 0, Math.PI * 2);
          ctx.fill();
        }
      }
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
