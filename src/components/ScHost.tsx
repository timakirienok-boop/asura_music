"use client";
import { useEffect, useRef } from "react";
import { useStore } from "@/lib/store";
import { setScHost } from "@/lib/scwidget";

/** Mount point of the official SoundCloud embed (shown only while it is the sound source). */
export default function ScHost() {
  const ref = useRef<HTMLDivElement>(null);
  const on = useStore((s) => s.streamMode && s.streamKind === "sc");
  useEffect(() => {
    setScHost(ref.current);
    return () => setScHost(null);
  }, []);
  return <div ref={ref} className={`sc-host ${on ? "on" : ""}`} />;
}
