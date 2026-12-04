// Saved song format v4: every chord is stored once.
//
// In memory the store still keeps two projections of each chord (the lyric row's
// `line.chords` and the Chords view's per-line blocks) next to `section.chords`.
// Both are rebuilt from `section.chords` after every edit, so the file only needs
// what they are built from:
//   - a chord: its line, its slot over the lyrics (null = no lyric slot), its length;
//   - a line: its Chords-view grid (bar length, locked length, crop).
// A chord's beat position is not stored: chords on a line play back to back, in order.
//
// Loading expands v4 back into the v3 shape so the existing load path (validation,
// repairs) handles every version the same way.

import { nanoid } from "nanoid";
import type { ChordSymbol } from "@/lib/music/chords";
import type { ChordAnchor, LyricLine, PatternBlock, PatternChord, Section, SectionChord, SerializedSong } from "@/store/song";

export interface ChordRecordV4 {
  id: string;
  chord: ChordSymbol;
  lineId: string;
  /** Position in the line's lyric chord row; null when the chord has no lyric slot. */
  slot: number | null;
  lengthBeats: number;
}

/** The line's bar grid in the Chords view. */
export interface LineGridV4 {
  id: string;
  beatsPerBar: number;
  lockedBeats?: number;
  playBeats?: number;
}

export type LineV4 = Omit<LyricLine, "chords" | "_isChordOverflow"> & { grid?: LineGridV4 };
export type SectionV4 = Omit<Section, "chords" | "lines"> & { lines: LineV4[]; chords: ChordRecordV4[] };
export type SongFileV4 = Omit<SerializedSong, "version" | "sections" | "progression"> & { version: 4; sections: SectionV4[] };
/** Any song file the app can open. */
export type SongFile = SerializedSong | SongFileV4;

const FALLBACK_LENGTH = 4;

/** Converts the in-memory song (as serialized by `toJSON`, overflow rows already folded) to v4. */
export function toV4(song: SerializedSong): SongFileV4 {
  const { progression, ...rest } = song;
  const sections = song.sections.map((sec): SectionV4 => {
    const blocks = progression.filter((p) => (p.sectionId ?? p.id) === sec.id);
    const lines = sec.lines.filter((l) => !l._isChordOverflow);
    // Same pairing the store uses: by lineId, then leftover blocks in order.
    const gridOf = new Map<string, PatternBlock>();
    for (const b of blocks) if (b.lineId && lines.some((l) => l.id === b.lineId) && !gridOf.has(b.lineId)) gridOf.set(b.lineId, b);
    const spare = blocks.filter((b) => ![...gridOf.values()].includes(b));
    for (const l of lines) if (!gridOf.has(l.id) && spare.length) gridOf.set(l.id, spare.shift()!);
    const lineOfBlock = new Map([...gridOf].map(([lineId, b]) => [b.id, lineId]));

    const chords: ChordRecordV4[] = [];
    for (const sc of sec.chords) {
      const lp = sc.lyricsPlacement;
      const pp = sc.progressionPlacement;
      const lineId = lp?.lineId ?? (pp ? lineOfBlock.get(pp.patternId) : undefined) ?? lines.at(-1)?.id;
      if (!lineId || (!lp && !pp)) continue;
      chords.push({ id: sc.id, chord: sc.chord, lineId, slot: lp?.slotIndex ?? null, lengthBeats: pp?.lengthBeats || FALLBACK_LENGTH });
    }

    const { chords: _chords, lines: _lines, ...secRest } = sec;
    return {
      ...secRest,
      lines: lines.map(({ chords: _c, _isChordOverflow: _o, ...l }) => {
        const b = gridOf.get(l.id);
        if (!b) return l;
        const grid: LineGridV4 = { id: b.id, beatsPerBar: b.beatsPerBar };
        if (b.lockedBeats != null) grid.lockedBeats = b.lockedBeats;
        if (b.playBeats != null) grid.playBeats = b.playBeats;
        return { ...l, grid };
      }),
      chords,
    };
  });
  return { ...rest, version: 4, sections };
}

/** Expands a v4 file into the v3 shape (chords mirrored on lines and blocks). */
export function fromV4(file: SongFileV4): SerializedSong {
  const songBpb = file.meta?.beatsPerBar ?? 4;
  const progression: PatternBlock[] = [];
  const sections = (file.sections ?? []).map((sec): Section => {
    const records = (sec.chords ?? []).filter((r) => r && r.lineId);
    const bpb = sec.timeSig?.beatsPerBar ?? songBpb;
    const sectionChords: SectionChord[] = [];
    const lines: LyricLine[] = (sec.lines ?? []).map(({ grid, ...l }) => {
      const mine = records.filter((r) => r.lineId === l.id);
      const blockId = grid?.id ?? nanoid();
      const beatsPerBar = grid?.beatsPerBar ?? bpb;
      let cursor = 0;
      const pcs: PatternChord[] = mine.map((r) => {
        const len = Math.max(0.5, Number(r.lengthBeats) || FALLBACK_LENGTH);
        const pc = { id: r.id, chord: r.chord, startBeat: cursor, lengthBeats: len, mirrorId: r.id };
        sectionChords.push({
          id: r.id,
          chord: r.chord,
          lyricsPlacement: r.slot != null ? { lineId: l.id, slotIndex: r.slot } : undefined,
          progressionPlacement: { patternId: blockId, startBeat: cursor, lengthBeats: len },
        });
        cursor += len;
        return pc;
      });
      // A lock shorter than its chords would cut them off; the store unlocks such blocks too.
      const lockedBeats = grid?.lockedBeats != null && cursor <= Math.max(beatsPerBar, grid.lockedBeats) + 1e-9 ? grid.lockedBeats : undefined;
      const capacity = Math.max(beatsPerBar, lockedBeats ?? cursor);
      progression.push({
        id: blockId,
        sectionId: sec.id,
        lineId: l.id,
        label: sec.label,
        bars: Math.max(1, Math.ceil(capacity / beatsPerBar - 1e-9)),
        beatsPerBar,
        ...(lockedBeats != null ? { lockedBeats } : {}),
        ...(grid?.playBeats != null ? { playBeats: grid.playBeats } : {}),
        chords: pcs,
      });
      const anchors: ChordAnchor[] = mine
        .filter((r) => r.slot != null)
        .map((r) => ({ id: r.id, offset: r.slot!, slotIndex: r.slot!, chord: r.chord, mirrorId: r.id }));
      return { ...l, chords: anchors };
    });
    return { ...sec, lines, chords: sectionChords } as Section;
  });
  const { sections: _s, version: _v, ...rest } = file;
  return { ...rest, version: 3, sections, progression } as SerializedSong;
}
