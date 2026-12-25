"use client";
import { useStore } from "./store";
import { bgPause } from "./keepalive";
import { scPause, scStop } from "./scwidget";
import { ytCtl } from "./ytplayer";
import { disableAudioProcessing, enableAudioProcessing, primeAudioContext, type EqSettings } from "./equalizer";

export type EqualizerActivationResult = "active" | "unavailable" | "error";

function isEqProxyUrl(url: string | null) {
  if (!url) return false;
  try {
    const parsed = new URL(url, window.location.href);
    return parsed.origin === window.location.origin && (parsed.pathname === "/api/audio/stream" || parsed.pathname === "/api/audio/hls");
  } catch {
    return false;
  }
}

/** Restore the source that was playing before an EQ hand-over failed. */
async function restoreSource(original: {
  streamMode: boolean;
  streamKind: "audio" | "sc";
  streamUrl: string | null;
  coverOnly: boolean;
  playing: boolean;
}, position: number) {
  const store = useStore.getState();
  if (original.streamMode && original.streamKind === "sc" && original.streamUrl) {
    await store.playSc(original.streamUrl, position);
  } else if (original.streamMode && original.streamUrl) {
    await store.playStream(original.streamUrl, position);
  } else {
    // The clip becomes the sound source again — the stream that was started for the equalizer
    // must stop first, otherwise the track keeps playing twice (clip + stream, slightly offset).
    bgPause();
    scPause();
    useStore.setState({
      streamMode: false,
      streamKind: "audio",
      streamUrl: null,
      coverOnly: original.coverOnly,
      bg: false,
      playing: original.playing,
      buffering: false,
    });
    if (original.playing) ytCtl.play();
    else ytCtl.pause();
  }
  if (!original.playing) {
    bgPause();
    scPause();
    useStore.setState({ playing: false, buffering: false });
  }
}

/**
 * Web Audio cannot read audio out of a cross-origin YouTube/SoundCloud iframe. When the
 * current track is playing in one of those players, find the same track's plain audio stream
 * and hand the player over to it before attaching the equalizer graph.
 */
export async function activateEqualizerForCurrent(settings: EqSettings): Promise<EqualizerActivationResult> {
  const state = useStore.getState();
  const current = state.current;
  if (!current) return "unavailable";
  primeAudioContext();

  const audioIsCurrent = state.bg || (state.streamMode && state.streamKind === "audio");
  // An already active graph on the current plain audio element needs no hand-over.
  if (state.eqProcessing && audioIsCurrent) {
    const ok = await enableAudioProcessing(settings);
    if (ok) return "active";
    disableAudioProcessing();
    useStore.setState({ eqProcessing: false });
    // Fall through to the proxy lookup: an old cross-origin element may not
    // be capturable even though the store still says that EQ was enabled.
  }

  // Reuse an EQ proxy instead of restarting the track unnecessarily.
  if (!state.eqProcessing && state.streamMode && state.streamKind === "audio" && isEqProxyUrl(state.streamUrl)) {
    const ok = await enableAudioProcessing(settings);
    if (ok) useStore.setState({ eqProcessing: true });
    return ok ? "active" : "error";
  }

  const trackId = current.ytId;
  const position = Math.max(0, state.time || ytCtl.time() || 0);
  const original = {
    streamMode: state.streamMode,
    streamKind: state.streamKind,
    streamUrl: state.streamUrl,
    coverOnly: state.coverOnly,
    playing: state.playing,
  };
  const qs = new URLSearchParams({
    ytId: current.ytId,
    artist: current.artist,
    title: current.title,
    duration: String(current.duration || 0),
  });
  if (current.scId) qs.set("scId", current.scId);
  qs.set("eq", "1");

  let data: { url?: string; format?: string; scUrl?: string } | null = null;
  try {
    const response = await fetch(`/api/audio?${qs}`);
    if (!response.ok) return "error";
    data = await response.json();
  } catch {
    return "error";
  }
  if (useStore.getState().current?.ytId !== trackId) return "error";
  if (!data?.url) return "unavailable";

  // Only stop the old source after we have a replacement. This keeps the original
  // YouTube/SoundCloud playback intact when no processable stream exists.
  bgPause();
  scStop();
  ytCtl.pause();

  let started = false;
  try {
    started = await useStore.getState().playStream(data.url!, position);
  } catch {
    started = false;
  }
  if (useStore.getState().current?.ytId !== trackId) return "error";
  if (!started) {
    await restoreSource(original, position);
    return "error";
  }

  if (!original.playing) {
    bgPause();
    useStore.setState({ playing: false, buffering: false });
  }
  const enabled = await enableAudioProcessing(settings);
  if (useStore.getState().current?.ytId !== trackId) {
    disableAudioProcessing();
    useStore.setState({ eqProcessing: false });
    return "error";
  }
  if (!enabled) {
    disableAudioProcessing();
    useStore.setState({ eqProcessing: false });
    await restoreSource(original, position);
    return "error";
  }

  useStore.setState({ eqProcessing: true, playing: original.playing, buffering: false });
  return "active";
}
