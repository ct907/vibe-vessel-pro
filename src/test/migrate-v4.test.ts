import { describe, it, expect } from "vitest";
import dreamon from "./dreamon-song.json";
import { migrateToV4, lyricOnlySectionBeats } from "@/lib/music/timeline";
import { useSongStore } from "@/store/song";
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
      t += (lenBySection.get(s.id) ?? lyricOnlySectionBeats(s.lines.length, old.meta.beatsPerBar)) * beatSec;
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
    const secondStart = lyricOnlySectionBeats(1, song.meta.beatsPerBar) * (60 / song.meta.bpm);
    expect(out.sections[1].startSec).toBeCloseTo(secondStart, 6);
  });
});

describe("migrateToV4 on older file versions", () => {
  const place = (s: ReturnType<typeof migrateToV4>) =>
    s.sections.flatMap((sec) =>
      sec.chords.map((c) => ({ id: c.id, lineId: c.lineId, slot: c.slot, startBeat: c.startBeat, lengthBeats: c.lengthBeats })),
    );

  it("v2 files (no section chord list, only line anchors and Arrange blocks) give the same result as v3", () => {
    const v3 = JSON.parse(JSON.stringify(old)) as SerializedSong;
    const v2 = JSON.parse(JSON.stringify(old)) as SerializedSong;
    v2.version = 2;
    for (const s of v2.sections) s.chords = [];
    const a = place(migrateToV4(v3));
    const b = place(migrateToV4(v2));
    expect(b.map((c) => c.id).sort()).toEqual(a.map((c) => c.id).sort());
    for (const c of a) expect(b.find((x) => x.id === c.id)).toEqual(c);
  });

  it("v1 files load through the existing loader and then convert without losing chords", () => {
    const v1 = {
      version: 1,
      meta: { title: "Old", keyRoot: "C", keyMode: "maj", bpm: 100 },
      lyrics: [
        { id: "l1", text: "first", chords: [{ id: "a1", offset: 0, slotIndex: 0, chord: { root: "C", quality: "maj", display: "C" }, mirrorId: "m1" }] },
        { id: "l2", text: "second", chords: [{ id: "a2", offset: 0, slotIndex: 0, chord: { root: "G", quality: "maj", display: "G" }, mirrorId: "m2" }] },
      ],
      progression: [
        {
          id: "p1",
          label: "Verse",
          bars: 2,
          beatsPerBar: 4,
          chords: [
            { id: "m1", chord: { root: "C", quality: "maj", display: "C" }, startBeat: 0, lengthBeats: 4, mirrorId: "a1" },
            { id: "m2", chord: { root: "G", quality: "maj", display: "G" }, startBeat: 4, lengthBeats: 4, mirrorId: "a2" },
          ],
        },
      ],
    };
    useSongStore.getState().loadFromJSON(v1);
    const out = migrateToV4(useSongStore.getState().toJSON());
    const chords = out.sections.flatMap((s) => s.chords);
    expect(chords).toHaveLength(2);
    expect(chords.map((c) => c.chord.display).sort()).toEqual(["C", "G"]);
    expect(out.sections[0].lines.map((l) => l.text)).toEqual(["first", "second"]);
  });
});
