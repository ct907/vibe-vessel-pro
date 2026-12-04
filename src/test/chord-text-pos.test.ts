import { describe, it, expect, beforeEach } from "vitest";
import { useSongStore } from "@/store/song";
import { nearestWordStart, resolveTextPositions, shiftTextPositions, stepWordStart } from "@/lib/lyric-anchor";

describe("lyric anchors", () => {
  it("snaps and steps by word start", () => {
    const t = "hello big world";
    expect(nearestWordStart(t, 7)).toBe(6);
    expect(stepWordStart(t, 0, 1)).toBe(6);
    expect(stepWordStart(t, 6, -1)).toBe(0);
    expect(stepWordStart(t, 10, 1)).toBeNull();
  });
  it("spreads unplaced chords over the words and never goes backwards", () => {
    expect(resolveTextPositions("one two three four", ["a", "b"], undefined)).toEqual([0, 8]);
    expect(resolveTextPositions("one two three", ["a", "b"], { a: 8, b: 4 })).toEqual([8, 8]);
  });
  it("keeps chords on their word when text before them changes", () => {
    expect(shiftTextPositions({ a: 4 }, ["a"], "one two", "oh one two")).toEqual({ a: 7 });
    expect(shiftTextPositions({ a: 4 }, ["a"], "one two", "one two!")).toEqual({ a: 4 });
  });
});

describe("setChordTextPos", () => {
  beforeEach(() => { localStorage.clear(); useSongStore.getState().resetSong(); });
  it("stores the position and reorders the line's chords to match", () => {
    const st = useSongStore.getState();
    const sec = st.sections[0];
    const line = sec.lines[0];
    st.setLineText(sec.id, line.id, "one two three");
    const a = st.placeChordInSlot(sec.id, line.id, 0, { root: "C", quality: "maj", display: "C" })!.id;
    const b = st.placeChordInSlot(sec.id, line.id, 2, { root: "G", quality: "maj", display: "G" })!.id;
    useSongStore.getState().setChordTextPos(sec.id, line.id, a, 8);
    useSongStore.getState().setChordTextPos(sec.id, line.id, b, 0);
    const s2 = useSongStore.getState().sections[0];
    expect(s2.chordTextPos).toMatchObject({ [a]: 8, [b]: 0 });
    const order = s2.chords.filter((c) => c.lyricsPlacement?.lineId === line.id).map((c) => c.id);
    expect(order).toEqual([b, a]);
  });
});

describe("time signature per section", () => {
  beforeEach(() => { localStorage.clear(); useSongStore.getState().resetSong(); });
  const lens = (sectionId: string) =>
    useSongStore.getState().sections.find((x) => x.id === sectionId)!.chords.map((c) => c.progressionPlacement?.lengthBeats);

  it("changes one section only, and keeps beats unless asked to rescale", () => {
    const st = useSongStore.getState();
    st.addSection("chorus", "Chorus");
    const [verse, chorus] = useSongStore.getState().sections;
    const vLine = verse.lines[0].id;
    useSongStore.getState().placeChordInSlot(verse.id, vLine, 0, { root: "C", quality: "maj", display: "C" });
    useSongStore.getState().placeChordInSlot(chorus.id, chorus.lines[0].id, 0, { root: "G", quality: "maj", display: "G" });
    expect(lens(verse.id)).toEqual([4]);

    useSongStore.getState().setTimeSignature(3, 4, { sectionId: verse.id });
    let s = useSongStore.getState();
    expect(s.meta.beatsPerBar).toBe(4);
    expect(s.sections[0].timeSig).toEqual({ beatsPerBar: 3, beatUnit: 4 });
    expect(s.progression.filter((p) => p.sectionId === verse.id).every((p) => p.beatsPerBar === 3)).toBe(true);
    expect(s.progression.filter((p) => p.sectionId === chorus.id).every((p) => p.beatsPerBar === 4)).toBe(true);
    expect(lens(verse.id)).toEqual([4]);

    useSongStore.getState().setTimeSignature(4, 4, { sectionId: verse.id, rescale: true });
    expect(lens(verse.id)).toEqual([5.5]);
    s = useSongStore.getState();
    useSongStore.getState().setTimeSignature(6, 8);
    s = useSongStore.getState();
    expect(s.meta.beatsPerBar).toBe(6);
    expect(s.sections[0].timeSig).toBeUndefined();
  });
});
