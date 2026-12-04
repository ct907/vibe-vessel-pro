import { describe, it, expect } from "vitest";
import dreamon from "./dreamon-song.json";
import tester from "./tester-jun26-song.json";
import { patternUsedBeats, useSongStore } from "@/store/song";
import { buildArrangement } from "@/lib/music/arrangement";

const load = (data: unknown) => useSongStore.getState().loadFromJSON(JSON.parse(JSON.stringify(data)));

/** Everything the app shows or plays, with ids, so two loads can be compared. */
const state = () => {
  const { sections, progression, meta } = useSongStore.getState();
  return {
    meta,
    sections: sections.map((s) => ({
      ...s,
      lines: s.lines.map((l) => ({ ...l, chords: [...l.chords].sort((a, b) => (a.slotIndex ?? 0) - (b.slotIndex ?? 0)) })),
    })),
    // Block labels aren't shown and aren't saved; they come back as the section's label.
    progression: progression.map(({ label: _label, ...p }) => p),
    playback: buildArrangement(sections, progression)?.chords,
  };
};

describe("saved format v4", () => {
  for (const [name, fixture] of [["Dream On", dreamon], ["tester song", tester]] as const) {
    it(`${name}: stores each chord once, with no lyric-row copies or blocks`, () => {
      load(fixture);
      const file = useSongStore.getState().toJSON();
      expect(file.version).toBe(4);
      expect("progression" in file).toBe(false);
      for (const s of file.sections) for (const l of s.lines) expect("chords" in l).toBe(false);
      const ids = file.sections.flatMap((s) => s.chords.map((c) => c.id));
      const live = useSongStore.getState().sections.flatMap((s) => s.chords.map((c) => c.id));
      expect([...ids].sort()).toEqual([...live].sort());
      expect(new Set(ids).size).toBe(ids.length);
    });

    it(`${name}: saving and reopening gives back the same song`, () => {
      load(fixture);
      const before = state();
      load(useSongStore.getState().toJSON());
      expect(state()).toEqual(before);
    });
  }

  it("keeps a line's locked length, crop and bar size", () => {
    load(dreamon);
    const st = useSongStore.getState();
    const [a, b] = st.progression;
    const lock = patternUsedBeats(a) + 8;
    st.setPatternLock(a.id, lock);
    st.setPatternPlayBeats(b.id, 6);
    const sid = st.sections[1].id;
    st.setTimeSignature(3, 4, { sectionId: sid, rescale: false });
    const before = state();
    load(useSongStore.getState().toJSON());
    const after = state();
    expect(after.progression.find((p) => p.id === a.id)?.lockedBeats).toBe(lock);
    expect(after.progression.find((p) => p.id === b.id)?.playBeats).toBe(6);
    expect(after.progression.filter((p) => p.sectionId === sid).every((p) => p.beatsPerBar === 3)).toBe(true);
    expect(after).toEqual(before);
  });

  it("v2 files still open and convert the same as v3", () => {
    load(dreamon);
    const fromV3 = useSongStore.getState().toJSON();
    const v2 = JSON.parse(JSON.stringify(dreamon));
    v2.version = 2;
    for (const s of v2.sections) s.chords = [];
    load(v2);
    const fromV2 = useSongStore.getState().toJSON();
    // Lines whose block had to be created on load get a fresh grid id.
    const norm = (f: typeof fromV3) => ({
      ...f,
      layoutMeta: undefined,
      sections: f.sections.map((s) => ({ ...s, lines: s.lines.map((l) => ({ ...l, grid: l.grid && { ...l.grid, id: "" } })) })),
    });
    expect(norm(fromV2)).toEqual(norm(fromV3));
  });

  it("v1 files still open and survive a v4 round trip", () => {
    load({
      version: 1,
      meta: { title: "Old", keyRoot: "C", keyMode: "maj", bpm: 100 },
      lyrics: [
        { id: "l1", text: "first", chords: [{ id: "a1", offset: 0, slotIndex: 0, chord: { root: "C", quality: "maj", display: "C" }, mirrorId: "m1" }] },
        { id: "l2", text: "second", chords: [{ id: "a2", offset: 0, slotIndex: 0, chord: { root: "G", quality: "maj", display: "G" }, mirrorId: "m2" }] },
      ],
      progression: [
        {
          id: "p1", label: "Verse", bars: 2, beatsPerBar: 4,
          chords: [
            { id: "m1", chord: { root: "C", quality: "maj", display: "C" }, startBeat: 0, lengthBeats: 4, mirrorId: "a1" },
            { id: "m2", chord: { root: "G", quality: "maj", display: "G" }, startBeat: 4, lengthBeats: 4, mirrorId: "a2" },
          ],
        },
      ],
    });
    load(useSongStore.getState().toJSON());
    const file = useSongStore.getState().toJSON();
    expect(file.sections.flatMap((s) => s.chords.map((c) => c.chord.display)).sort()).toEqual(["C", "G"]);
    expect(file.sections[0].lines.map((l) => l.text)).toEqual(["first", "second"]);
  });

  it("rejects malformed chords in a v4 file like in older files", () => {
    load(dreamon);
    const file = useSongStore.getState().toJSON();
    const bad = JSON.parse(JSON.stringify(file));
    bad.sections[0].chords[0].chord = { display: "<img src=x>" };
    load(bad);
    const ids = useSongStore.getState().sections.flatMap((s) => s.chords.map((c) => c.id));
    expect(ids).not.toContain(file.sections[0].chords[0].id);
  });
});
