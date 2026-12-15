"use client";
import { useRef } from "react";
import { useStore } from "@/lib/store";
import { Presence } from "./ui";

export default function Toast() {
  const toast = useStore((s) => s.toast);
  const last = useRef("");
  if (toast) last.current = toast;
  return (
    <Presence open={!!toast} origin="center" className="pointer-events-none fixed left-1/2 top-16 z-[70] -translate-x-1/2">
      <div className="glass-strong rounded-full px-5 py-2.5 text-[13px] font-medium" style={{ boxShadow: "0 10px 40px -10px var(--accent-glow)" }}>
        {last.current}
      </div>
    </Presence>
  );
}
