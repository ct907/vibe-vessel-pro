import { describe, it, expect } from "vitest";
import { stretchChannels, stretchRate, withinStretchCap } from "@/lib/audio/stretch";
import { fitToBars } from "@/components/arrange/StretchButton";
import type { RecClip } from "@/store/recordings";

const sr = 44100;
const sine = (hz: number, sec: number) => Float32Array.from({ length: Math.round(sr * sec) }, (_, i) => 0.5 * Math.sin((2 * Math.PI * hz * i) / sr));
const freq = (x: Float32Array) => { let zc = 0; for (let i = 1; i < x.length; i++) if (x[i - 1] < 0 && x[i] >= 0) zc++; return zc / (x.length / sr); };

describe("stretch", () => {
  it("rate and cap", () => {
    expect(stretchRate(4, 5)).toBeCloseTo(0.8);
    expect(withinStretchCap(0.8)).toBe(true);
    expect(withinStretchCap(1.25)).toBe(true);
    expect(withinStretchCap(0.7)).toBe(false);
  });
  it("changes length by the rate and keeps pitch", async () => {
    const [out] = await stretchChannels([sine(440, 2)], sr, 0.8);
    expect(out.length).toBe(Math.round(sr * 2 / 0.8));
    const mid = out.subarray(sr * 0.5, sr * 2);
    expect(freq(mid)).toBeGreaterThan(425);
    expect(freq(mid)).toBeLessThan(455);
    expect(Math.max(...mid)).toBeGreaterThan(0.3);
  });
});

import { useRecordingsStore, referencedRecordingBlobIds } from "@/store/recordings";

describe("clip stretch bookkeeping", () => {
  it("rescales the clip, keeps the original referenced, and reverts exactly", () => {
    useRecordingsStore.setState({
      tracks: [{
        id: "t", name: "T", color: "red", gainDb: 0, pan: 0, muted: false, soloed: false, offsetMs: 0,
        clips: [{ blobId: "orig", mime: "audio/wav", durationSec: 10, startSec: 4, trimStartSec: 1, trimEndSec: 9 }],
      }],
    });
    const st = useRecordingsStore.getState();
    st.applyClipStretch("t", "orig", "new", 0.8);
    let c = useRecordingsStore.getState().tracks[0].clips[0];
    expect(c.blobId).toBe("new");
    expect(c.durationSec).toBeCloseTo(12.5);
    expect(c.startSec).toBe(4);
    expect(c.stretch).toEqual({ originalBlobId: "orig", rate: 0.8 });
    expect(referencedRecordingBlobIds().sort()).toEqual(["new", "orig"]);
    expect(st.revertClipStretch("t", "new")).toBe("orig");
    c = useRecordingsStore.getState().tracks[0].clips[0];
    expect([c.blobId, c.durationSec, c.trimStartSec, c.trimEndSec, c.stretch]).toEqual(["orig", 10, 1, 9, undefined]);
  });
});

describe("fitToBars", () => {
  const clip = (body: number, rate?: number): RecClip => ({
    blobId: "b", mime: "audio/wav", durationSec: body, startSec: 0, trimStartSec: 0, trimEndSec: body,
    ...(rate ? { stretch: { originalBlobId: "o", rate } } : {}),
  });

  it("speeds a clip to the nearest whole number of bars", () => {
    expect(fitToBars(clip(5), 2.5)).toBeNull();
    const fit = fitToBars(clip(5.5), 2.5)!;
    expect(fit.bars).toBe(2);
    expect(fit.rate).toBeCloseTo(1.1);
  });

  it("measures the speed against the original recording", () => {
    // Already at 110 %: a 4.4 s body fits 2 bars of 2.5 s at 0.968× of the current speed.
    const fit = fitToBars(clip(4.4, 1.1), 2.5)!;
    expect(fit.bars).toBe(2);
    expect(fit.rate).toBeCloseTo(1.1 * (4.4 / 5));
  });

  it("returns null past the stretch limit", () => {
    expect(fitToBars(clip(3.6), 2.5)).toBeNull();
  });
});
