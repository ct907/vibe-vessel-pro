import { describe, it, expect, beforeEach } from "vitest";
import { useSongStore } from "@/store/song";
import { LEAD_IN, anchorStops, planStep, resolveTextPositions, shiftTextPositions, stepStop } from "@/lib/lyric-anchor";

describe("lyric anchors", () => {
  it("steps by word start, with a stop before the first word and after the last", () => {
    const t = "hello big world";
    expect(anchorStops(t)).toEqual([LEAD_IN, 0, 6, 10, 15]);
    expect(anchorStops("  ")).toEqual([]);
    expect(stepStop(t, 0, 1)).toBe(6);
    expect(stepStop(t, 6, -1)).toBe(0);
    expect(stepStop(t, 0, -1)).toBe(LEAD_IN);
    expect(stepStop(t, 10, 1)).toBe(15);
    expect(stepStop(t, 15, 1)).toBeNull();
    expect(stepStop(t, LEAD_IN, -1)).toBeNull();
  });
  it("keeps edge positions only while the line has words", () => {
    expect(resolveTextPositions("one two", ["a", "b"], { a: LEAD_IN, b: 7 })).toEqual([LEAD_IN, 7]);
    expect(resolveTextPositions("", ["a"], { a: LEAD_IN })).toEqual([0]);
  });
  it("spreads unplaced chords over the words and never goes backwards", () => {
    expect(resolveTextPositions("one two three four", ["a", "b"], undefined)).toEqual([0, 8]);
    expect(resolveTextPositions("one two three", ["a", "b"], { a: 8, b: 4 })).toEqual([8, 8]);
  });
  it("keeps chords on their word when text before them changes", () => {
    expect(shiftTextPositions({ a: 4 }, ["a"], "one two", "oh one two")).toEqual({ a: 7 });
    expect(shiftTextPositions({ a: 4 }, ["a"], "one two", "one two!")).toEqual({ a: 4 });
  });
  it("keeps a chord after the last word at the end as the line grows or shrinks", () => {
    expect(shiftTextPositions({ a: 7 }, ["a"], "one two", "one two three")).toEqual({ a: 13 });
    expect(shiftTextPositions({ a: 13 }, ["a"], "one two three", "one two")).toEqual({ a: 7 });
    expect(shiftTextPositions({ a: LEAD_IN }, ["a"], "one two", "oh one two")).toEqual({ a: LEAD_IN });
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

describe("arrow steps", () => {
  beforeEach(() => { localStorage.clear(); useSongStore.getState().resetSong(); });
  const setup = () => {
    const st = useSongStore.getState();
    const sec = st.sections[0];
    const line = sec.lines[0];
    st.setLineText(sec.id, line.id, "This is great for us");
    const ids = ["Dm", "G", "C", "Am"].map((c, i) =>
      useSongStore.getState().placeChordInSlot(sec.id, line.id, i * 2, { root: c[0], quality: c.length > 1 ? "min" : "maj", display: c })!.id);
    const step = (id: string, dir: -1 | 1) => {
      const s = useSongStore.getState().sections[0];
      const order = s.chords.filter((c) => c.lyricsPlacement?.lineId === line.id).sort((a, b) => a.lyricsPlacement!.slotIndex - b.lyricsPlacement!.slotIndex).map((c) => c.id);
      const plan = planStep("This is great for us", order, s.chordTextPos, id, dir);
      if (plan) useSongStore.getState().setChordTextPos(s.id, line.id, id, plan.pos, plan.side);
      return useSongStore.getState().sections[0].chords.filter((c) => c.lyricsPlacement?.lineId === line.id).sort((a, b) => a.lyricsPlacement!.slotIndex - b.lyricsPlacement!.slotIndex).map((c) => c.id);
    };
    return { ids, step };
  };

  it("moving left swaps with each neighbour in turn, one place per press", () => {
    const { ids: [dm, g, c, am], step } = setup();
    expect(step(am, -1)).toEqual([dm, g, am, c]);
    expect(step(am, -1)).toEqual([dm, am, g, c]);
    expect(step(am, -1)).toEqual([am, dm, g, c]);
  });

  it("moving right with nothing in the way takes the next word on the first press", () => {
    const { ids: [, , , am], step } = setup();
    step(am, 1);
    expect(useSongStore.getState().sections[0].chordTextPos?.[am]).toBe(18);
    step(am, 1);
    expect(useSongStore.getState().sections[0].chordTextPos?.[am]).toBe(20);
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

describe("setChordTextPos at the line edges", () => {
  beforeEach(() => { localStorage.clear(); useSongStore.getState().resetSong(); });
  it("puts a chord before the first word and another after the last", () => {
    const st = useSongStore.getState();
    const sec = st.sections[0];
    const line = sec.lines[0];
    st.setLineText(sec.id, line.id, "one two");
    const a = st.placeChordInSlot(sec.id, line.id, 0, { root: "C", quality: "maj", display: "C" })!.id;
    const b = st.placeChordInSlot(sec.id, line.id, 2, { root: "G", quality: "maj", display: "G" })!.id;
    useSongStore.getState().setChordTextPos(sec.id, line.id, b, LEAD_IN);
    useSongStore.getState().setChordTextPos(sec.id, line.id, a, 7);
    const s2 = useSongStore.getState().sections[0];
    expect(s2.chordTextPos).toMatchObject({ [a]: 7, [b]: LEAD_IN });
    expect(s2.chords.filter((c) => c.lyricsPlacement?.lineId === line.id).map((c) => c.id)).toEqual([b, a]);
    useSongStore.getState().setLineText(sec.id, line.id, "one two three");
    expect(useSongStore.getState().sections[0].chordTextPos).toMatchObject({ [a]: 13, [b]: LEAD_IN });
  });
});
