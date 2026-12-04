import { getDefaults } from "@/store/defaults";

/** What the browser reports for playback delay on this device, in seconds. */
export function outputLatencySec(ac: AudioContext): number {
  return (ac.outputLatency || 0) + (ac.baseLatency || 0);
}

/** Mic delay reported by the input track, in seconds (0 when the browser doesn't say). */
export function inputLatencySec(stream: MediaStream): number {
  const l = (stream.getAudioTracks()[0]?.getSettings() as { latency?: number } | undefined)?.latency;
  return typeof l === "number" && Number.isFinite(l) ? l : 0;
}

/**
 * How late a take recorded over backing lands: the player hears the backing late
 * (output) and the mic hears them late (input). Plus the user's manual offset.
 */
export function roundTripSec(ac: AudioContext, inputSec: number): number {
  return Math.max(0, outputLatencySec(ac) + inputSec + getDefaults().recordLatencyMs / 1000);
}
