import { describe, it, expect } from "vitest";
import { useSongStore } from "@/store/song";
import dreamon from "./dreamon-song.json";

/**
 * Conservation invariants: store operations must never silently create
 * (duplicate) or lose chords, nor break the SectionChord <-> mirror linkage.
 * Regression for duplicateSection doubling its chords and for the lyric
 * edge-hop splitting a chord into a lyric-only + leftover progression-only one.
 */
function expectConsistent(label: string) {
  const s = useSongStore.getState();
  const allIds: string[] = [];
  for (const sec of s.sections) {
    for (const c of sec.chords) {
      allIds.push(c.id);
      expect(
        !!(c.lyricsPlacement || c.progressionPlacement),
        `${label}: ${sec.label}/${c.chord.display} has no placement`,
      ).toBe(true);
    }
    // line.chords mirror is a bijection of the lyric SSOT.
    const lyricSC = new Set(sec.chords.filter((c) => c.lyricsPlacement).map((c) => c.id));
    const anchorIds = sec.lines.flatMap((l) => l.chords.map((a) => a.id));
    expect(anchorIds.length, `${label}: ${sec.label} anchors vs lyric SSOT`).toBe(lyricSC.size);
    for (const id of anchorIds) expect(lyricSC.has(id), `${label}: ${sec.label} ghost anchor`).toBe(true);
    // pattern.chords mirror is a bijection of the progression SSOT.
    const progSC = new Set(sec.chords.filter((c) => c.progressionPlacement).map((c) => c.id));
    const pcIds = s.progression
      .filter((p) => (p.sectionId ?? p.id) === sec.id)
      .flatMap((p) => p.chords.map((c) => c.id));
    expect(pcIds.length, `${label}: ${sec.label} pattern chords vs prog SSOT`).toBe(progSC.size);
    for (const id of pcIds) expect(progSC.has(id), `${label}: ${sec.label} ghost pattern chord`).toBe(true);
  }
  expect(new Set(allIds).size, `${label}: duplicate SectionChord ids`).toBe(allIds.length);
}
const reload = () => useSongStore.getState().loadFromJSON(JSON.parse(JSON.stringify(dreamon)));

describe("chord conservation", () => {
  it("duplicateSection copies, never doubles", () => {
    reload();
    const chorus = useSongStore.getState().sections.find((s) => s.type === "chorus")!;
    const before = chorus.chords.length;
    const newId = useSongStore.getState().duplicateSection(chorus.id)!;
    expectConsistent("duplicateSection");
    const dup = useSongStore.getState().sections.find((s) => s.id === newId)!;
    expect(dup.chords.length).toBe(before);
    // Every copied chord keeps BOTH placements where the source had them.
    expect(dup.chords.filter((c) => c.lyricsPlacement && c.progressionPlacement).length)
      .toBe(chorus.chords.filter((c) => c.lyricsPlacement && c.progressionPlacement).length);
  });

  it("hopping a chord to an adjacent row conserves it", () => {
    reload();
    const sec = useSongStore.getState().sections.find(
      (s) => s.lines.length >= 2 && s.chords.some((c) => c.lyricsPlacement && c.progressionPlacement),
    )!;
    const total = useSongStore.getState().sections.reduce((n, x) => n + x.chords.length, 0);
    const c = sec.chords.find((x) => x.lyricsPlacement && x.progressionPlacement)!;
    useSongStore.getState().moveChordsToAdjacentRow(sec.id, c.lyricsPlacement!.lineId, [c.id], 1);
    expectConsistent("hop");
    expect(useSongStore.getState().sections.reduce((n, x) => n + x.chords.length, 0)).toBe(total);
  });

  it("loading the project is already consistent", () => {
    reload();
    expectConsistent("load");
  });
});

describe("moving lines between sections", () => {
  const chordsOf = () => useSongStore.getState().sections.flatMap((s) => s.chords.map((c) => c.id)).sort();

  it("moveLines keeps every chord once and the mirrors consistent", () => {
    reload();
    const before = chordsOf();
    const st = useSongStore.getState();
    const from = st.sections[1];
    const to = st.sections[0];
    const ids = from.lines.slice(0, 2).map((l) => l.id);
    const textOf = ids.map((id) => from.lines.find((l) => l.id === id)!.text);
    st.moveLines(ids, to.id, to.lines[0].id);
    expectConsistent("moveLines");
    expect(chordsOf()).toEqual(before);
    const after = useSongStore.getState().sections[0];
    expect(after.lines.slice(1, 3).map((l) => l.text)).toEqual(textOf);
    useSongStore.getState().undo();
    expectConsistent("moveLines undo");
    expect(chordsOf()).toEqual(before);
    expect(useSongStore.getState().sections[1].lines.length).toBe(from.lines.length);
  });

  it("moving every line out leaves the source with one blank row", () => {
    reload();
    const before = chordsOf();
    const st = useSongStore.getState();
    const from = st.sections[1];
    st.moveLines(from.lines.map((l) => l.id), st.sections[0].id, null);
    expectConsistent("move all");
    expect(chordsOf()).toEqual(before);
    expect(useSongStore.getState().sections[1].lines).toHaveLength(1);
  });

  it("splitSection moves the lines from the chosen one down into a new section", () => {
    reload();
    const before = chordsOf();
    const st = useSongStore.getState();
    const sec = st.sections.find((x) => x.lines.length >= 3)!;
    const at = sec.lines[1];
    const newId = st.splitSection(sec.id, at.id)!;
    expectConsistent("split");
    expect(chordsOf()).toEqual(before);
    const s2 = useSongStore.getState();
    const i = s2.sections.findIndex((x) => x.id === sec.id);
    expect(s2.sections[i + 1].id).toBe(newId);
    expect(s2.sections[i].lines).toHaveLength(1);
    expect(s2.sections[i + 1].lines.map((l) => l.id)).toEqual(sec.lines.slice(1).map((l) => l.id));
  });
});
