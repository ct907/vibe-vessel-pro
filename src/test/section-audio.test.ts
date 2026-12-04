import { describe, it, expect } from "vitest";
import { clipsOverSection, fmtTimecode } from "@/lib/music/timeline";
import type { RecTrack } from "@/store/recordings";

const track = (clips: { start: number; len: number }[]): RecTrack => ({
  id: "t1", name: "Track 1", color: "red", gainDb: 0, pan: 0, muted: false, soloed: false, offsetMs: 0,
  clips: clips.map((c, i) => ({ blobId: `b${i}`, mime: "audio/webm", durationSec: c.len, startSec: c.start, trimStartSec: 0, trimEndSec: c.len })),
});

describe("clipsOverSection", () => {
  const verse = { startSec: 0, endSec: 20 };
  const chorus = { startSec: 20, endSec: 40 };

  it("lists a clip on every section it crosses, with its own start and end", () => {
    const t = [track([{ start: 10, len: 20 }])];
    expect(clipsOverSection(verse, t).map((c) => [c.startSec, c.endSec])).toEqual([[10, 30]]);
    expect(clipsOverSection(chorus, t).map((c) => [c.startSec, c.endSec])).toEqual([[10, 30]]);
  });

  it("ignores clips that only touch the boundary", () => {
    const t = [track([{ start: 0, len: 20 }])];
    expect(clipsOverSection(chorus, t)).toHaveLength(0);
  });

  it("formats timecodes as m:ss", () => {
    expect(fmtTimecode(75.9)).toBe("1:15");
    expect(fmtTimecode(5)).toBe("0:05");
  });
});
