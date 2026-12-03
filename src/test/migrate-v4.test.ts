import { describe, it, expect } from "vitest";
import dreamon from "./dreamon-song.json";
import { migrateToV4, EMPTY_SECTION_BARS } from "@/lib/music/timeline";
import { buildArrangement } from "@/lib/music/arrangement";
import type { SerializedSong } from "@/store/song";

const old = dreamon as unknown as SerializedSong;

describe("migrateToV4 on the Dream On fixture", () => {
  const out = migrateToV4(JSON.parse(JSON.stringify(old)));
  const beatSec = 60 / old.meta.bpm;

  it("drops the Arrange blocks and the per-line chord copies", () => {
    expect(out.version).toBe(4);
    expect("progression" in out).toBe(false);
    for (const s of out.sections) for (const l of s.lines) expect("chords" in l).toBe(false);
  });

  it("keeps every chord exactly once", () => {
    const oldIds = old.sections.flatMap((s) => s.chords.map((c) => c.id)).sort();
    const newIds = out.sections.flatMap((s) => s.chords.map((c) => c.id)).sort();
    expect(newIds).toEqual(oldIds);
    expect(new Set(newIds).size).toBe(newIds.length);
  });

  it("keeps each chord's beat position within its section", () => {
    const arr = buildArrangement(old.sections, old.progression)!;
    const spanStart = new Map(arr.sections.map((s) => [s.sectionId, s.startBeat]));
    arr.refs.forEach((ref, i) => {
      const ev = arr.chords[i];
      const rec = out.sections.flatMap((s) => s.chords).find((c) => c.id === ref.patternChordId)!;
      expect(rec.startBeat).toBeCloseTo(ev.startBeat - spanStart.get(ev.sectionId)!, 6);
      expect(rec.lengthBeats).toBeCloseTo(ev.lengthBeats, 6);
    });
  });

  it("lays sections out contiguously on the clock", () => {
    const arr = buildArrangement(old.sections, old.progression)!;
    const lenBySection = new Map(arr.sections.map((s) => [s.sectionId, s.lengthBeats]));
    let t = 0;
    for (const s of out.sections) {
      expect(s.startSec).toBeCloseTo(t, 6);
      t += (lenBySection.get(s.id) ?? EMPTY_SECTION_BARS * old.meta.beatsPerBar) * beatSec;
    }
    expect(out.meta.endSec).toBeCloseTo(t, 6);
  });

  it("preserves lyric order and text", () => {
    expect(out.sections.map((s) => s.lines.map((l) => l.text))).toEqual(
      old.sections.map((s) => s.lines.map((l) => l.text)),
    );
  });

  it("places each line's chords on consecutive rows with increasing slots, in beat order", () => {
    for (const s of out.sections) {
      const byLine = new Map<string, typeof s.chords>();
      for (const c of s.chords) if (c.lineId) byLine.set(c.lineId, [...(byLine.get(c.lineId) ?? []), c]);
      for (const chords of byLine.values()) {
        const byPlace = [...chords].sort((a, b) => a.row! - b.row! || (a.slot ?? 0) - (b.slot ?? 0)).map((c) => c.id);
        const byBeat = [...chords].sort((a, b) => a.startBeat - b.startBeat).map((c) => c.id);
        expect(byPlace).toEqual(byBeat);
        const rows = [...new Set(chords.map((c) => c.row!))].sort((a, b) => a - b);
        expect(rows).toEqual(rows.map((_, i) => i));
      }
    }
  });
});

describe("migrateToV4 edge cases", () => {
  it("gives a lyric-only section a default length and keeps orphan line chords", () => {
    const song = JSON.parse(JSON.stringify(old)) as SerializedSong;
    const first = song.sections[0];
    const lyricOnly = {
      ...JSON.parse(JSON.stringify(first)),
      id: "lyric-only",
      chords: [],
      lines: [
        {
          id: "L1",
          text: "no blocks here",
          chords: [{ id: "orphan", offset: 0, slotIndex: 1, chord: { root: "C", quality: "maj", display: "C" } }],
        },
      ],
    };
    song.sections = [lyricOnly, ...song.sections];
    const out = migrateToV4(song);
    expect(out.sections[0].chords).toHaveLength(1);
    expect(out.sections[0].chords[0]).toMatchObject({ id: "orphan", lineId: "L1", row: 0, slot: 1, startBeat: 0, lengthBeats: 4 });
    const secondStart = EMPTY_SECTION_BARS * song.meta.beatsPerBar * (60 / song.meta.bpm);
    expect(out.sections[1].startSec).toBeCloseTo(secondStart, 6);
  });
});
