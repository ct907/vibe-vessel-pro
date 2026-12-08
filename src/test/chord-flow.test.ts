import { describe, it, expect, beforeEach } from "vitest";
import { useSongStore } from "@/store/song";

const C = (root: string) => ({ root, quality: "maj" as const, display: root });
const lineCounts = () => {
  const s = useSongStore.getState();
  return s.sections[0].lines.filter((l) => !l._isChordOverflow).map((l) => s.progression.find((p) => p.lineId === l.id)?.chords.length ?? 0);
};

describe("adding chords flows onto new lines by bars per line", () => {
  beforeEach(() => { localStorage.clear(); useSongStore.getState().resetSong(); });

  it("fills a line to its bars, then starts a new line", () => {
    const st = useSongStore.getState();
    const first = st.progression[0].id;
    st.setSectionBarsPerLine(st.sections[0].id, 2);
    const beats = useSongStore.getState().progression[0].beatsPerBar;
    const per = Math.floor((2 * beats) / 4);
    for (let i = 0; i < per + 1; i++) useSongStore.getState().addChordToPatternSlot(first, C("C"), i, 4);
    expect(lineCounts()).toEqual([per, 1]);
  });

  it("keeps filling the new line from the same starting block, in order", () => {
    const st = useSongStore.getState();
    const first = st.progression[0].id;
    const secId = st.sections[0].id;
    st.setSectionBarsPerLine(secId, 1);
    const r = useSongStore.getState().addChordsFlowing(first, ["C", "D", "E", "F", "G"].map(C), 4);
    expect(lineCounts().reduce((a, b) => a + b, 0)).toBe(5);
    expect(lineCounts().every((n) => n <= 1 || n * 4 <= useSongStore.getState().progression[0].beatsPerBar)).toBe(true);
    expect(r?.slotIndex).toBeGreaterThan(0);
    const order = useSongStore.getState().sections[0].chords.map((c) => c.chord.root);
    expect(order).toEqual(["C", "D", "E", "F", "G"]);
  });

  it("uses the next line when it has no chords yet", () => {
    const st = useSongStore.getState();
    const secId = st.sections[0].id;
    st.setSectionBarsPerLine(secId, 1);
    st.addLine(secId);
    const first = useSongStore.getState().progression[0].id;
    useSongStore.getState().addChordsFlowing(first, ["C", "D"].map(C), 4);
    expect(useSongStore.getState().sections[0].lines.filter((l) => !l._isChordOverflow)).toHaveLength(2);
    expect(lineCounts()).toEqual([1, 1]);
  });

  it("a locked line spills at its lock", () => {
    const st = useSongStore.getState();
    const first = st.progression[0].id;
    const bpb = st.progression[0].beatsPerBar;
    st.setPatternLock(first, bpb * 2);
    useSongStore.getState().addChordsFlowing(first, ["C", "D", "E"].map(C), bpb);
    expect(lineCounts()).toEqual([2, 1]);
  });
});

describe("sound layer clips", () => {
  it("fill a part across a section, and duplicating the section copies its clips", () => {
    const st = useSongStore.getState();
    const sec = st.sections[0];
    const line = sec.lines[0].id;
    st.setLayerClips(sec.id, line, "drums", [{ start: 0, len: 2 }, { start: 3, len: 1 }]);
    useSongStore.getState().fillLayer("bass", "all");
    const after = useSongStore.getState().sections[0];
    expect(after.layerClips?.[line]?.bass?.length).toBe(1);
    const copyId = useSongStore.getState().duplicateSection(sec.id)!;
    const copy = useSongStore.getState().sections.find((s) => s.id === copyId)!;
    expect(copy.layerClips?.[copy.lines[0].id]?.drums).toEqual([{ start: 0, len: 2 }, { start: 3, len: 1 }]);
    useSongStore.getState().fillLayer("drums", "follow", sec.id);
    expect(useSongStore.getState().sections[0].layerClips?.[line]?.drums).toBeUndefined();
  });
});
