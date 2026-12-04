import { describe, it, expect, beforeEach } from "vitest";
import { roundTripSec, inputLatencySec } from "@/lib/audio/latency";
import { useDefaultsStore } from "@/store/defaults";

const ac = (outputLatency: number, baseLatency: number) => ({ outputLatency, baseLatency }) as unknown as AudioContext;

describe("recording latency", () => {
  beforeEach(() => useDefaultsStore.getState().setRecordLatencyMs(0));

  it("adds output, base and input latency", () => {
    expect(roundTripSec(ac(0.02, 0.005), 0.01)).toBeCloseTo(0.035);
  });

  it("adds the manual offset and never goes below zero", () => {
    useDefaultsStore.getState().setRecordLatencyMs(40);
    expect(roundTripSec(ac(0.02, 0), 0)).toBeCloseTo(0.06);
    useDefaultsStore.getState().setRecordLatencyMs(-200);
    expect(roundTripSec(ac(0.02, 0), 0)).toBe(0);
  });

  it("reads the mic's reported latency when there is one", () => {
    const stream = (latency?: number) => ({ getAudioTracks: () => [{ getSettings: () => ({ latency }) }] }) as unknown as MediaStream;
    expect(inputLatencySec(stream(0.012))).toBe(0.012);
    expect(inputLatencySec(stream())).toBe(0);
  });
});
