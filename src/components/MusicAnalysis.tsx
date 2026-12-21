"use client";
import { useEffect } from "react";
import { useStore } from "@/lib/store";
import { ytCtl } from "@/lib/ytplayer";
import { isAudioProcessingEnabled } from "@/lib/equalizer";
import {
  pauseMusicAnalysis,
  startMusicAnalysis,
  stopMusicAnalysis,
  syncMusicAnalysis,
} from "@/lib/musicAnalysis";

function playbackPosition() {
  const state = useStore.getState();
  return state.bg || state.streamMode ? state.time : ytCtl.time() || state.time;
}

/** Owns the optional silent analyser stream; the visible player remains untouched. */
export default function MusicAnalysis() {
  const current = useStore((s) => s.current);
  const playing = useStore((s) => s.playing);
  const buffering = useStore((s) => s.buffering);
  const bg = useStore((s) => s.bg);
  const eqProcessing = useStore((s) => s.eqProcessing);

  useEffect(() => {
    if (!current) {
      stopMusicAnalysis();
      return;
    }
    if (!playing || buffering || bg || eqProcessing || isAudioProcessingEnabled()) {
      pauseMusicAnalysis();
      return;
    }
    void startMusicAnalysis(current, playbackPosition);
  }, [current, playing, buffering, bg, eqProcessing]);

  useEffect(() => {
    const onVisibility = () => {
      if (document.hidden) {
        pauseMusicAnalysis();
        return;
      }
      const state = useStore.getState();
      if (state.current && state.playing && !state.buffering && !state.bg && !state.eqProcessing && !isAudioProcessingEnabled()) {
        void startMusicAnalysis(state.current, playbackPosition);
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    const timer = setInterval(() => {
      const state = useStore.getState();
      if (document.hidden || !state.playing || !state.current || state.buffering || state.bg || state.eqProcessing || isAudioProcessingEnabled()) return;
      syncMusicAnalysis(playbackPosition());
    }, 250);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      clearInterval(timer);
      stopMusicAnalysis();
    };
  }, []);

  return null;
}
