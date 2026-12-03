import type { ChordSymbol } from "@/lib/music/chords";
import { patternPlayBeats, type LyricLine, type Section, type SerializedSong } from "@/store/song";

/** Lyric-only sections had no time in the old arrangement; they get this much on the clock. */
export const EMPTY_SECTION_BARS = 4;

/** Where a chord lands when its old data gave no beat position. */
const FALLBACK_CHORD_BEATS = 4;

export interface ChordRecord {
  id: string;
  chord: ChordSymbol;
  lineId: string | null;
  /** Overflow row of the line's chord row (0 = the first row). Null when lineId is null. */
  row: number | null;
  slot: number | null;
  /** Beats from the owning section's start. */
  startBeat: number;
  lengthBeats: number;
}

export type SectionV4 = Omit<Section, "chords" | "lines" | "chordsVisible"> & {
  /** Position on the master clock. Length is derived from the next section's start. */
  startSec: number;
  /** Overrides the song's time signature for this section only. */
  beatsPerBar?: number;
  beatUnit?: number;
  lines: Omit<LyricLine, "chords">[];
  chords: ChordRecord[];
};

export type SongV4 = Omit<SerializedSong, "version" | "sections" | "progression" | "meta"> & {
  version: 4;
  meta: SerializedSong["meta"] & { tempoSet: boolean; endSec: number };
  sections: SectionV4[];
};

/** Converts a v2/v3 song (chords mirrored on lines, sections and Arrange blocks) to one chord record each. */
export function migrateToV4(song: SerializedSong): SongV4 {
  const { bpm, beatsPerBar } = song.meta;
  const beatSec = 60 / bpm;
  let cursorBeat = 0;

  const sections = song.sections.map((sec): SectionV4 => {
    const patterns = song.progression.filter((p) => (p.sectionId ?? p.id) === sec.id);
    const offsets = new Map<string, number>();
    let accBeats = 0;
    for (const p of patterns) {
      offsets.set(p.id, accBeats);
      accBeats += patternPlayBeats(p);
    }
    const lengthBeats = patterns.length ? accBeats : EMPTY_SECTION_BARS * beatsPerBar;

    const records: ChordRecord[] = [];
    const seen = new Set<string>();
    const unplaced: ChordRecord[] = [];
    const anchorFor = (id: string, mirrorId?: string) => {
      for (const line of sec.lines) {
        const a = line.chords.find((x) => x.id === id || x.mirrorId === id || (mirrorId != null && (x.id === mirrorId || x.mirrorId === mirrorId)));
        if (a) return { lineId: line.id, slot: a.slotIndex ?? null };
      }
      return { lineId: null, slot: null };
    };

    if (sec.chords.length > 0) {
      for (const sc of sec.chords) {
        const pp = sc.progressionPlacement;
        const base = pp ? offsets.get(pp.patternId) : undefined;
        const rec: ChordRecord = {
          id: sc.id,
          chord: sc.chord,
          lineId: sc.lyricsPlacement?.lineId ?? null,
          row: null,
          slot: sc.lyricsPlacement?.slotIndex ?? null,
          startBeat: pp && base != null ? base + pp.startBeat : -1,
          lengthBeats: pp?.lengthBeats ?? FALLBACK_CHORD_BEATS,
        };
        seen.add(sc.id);
        (rec.startBeat < 0 ? unplaced : records).push(rec);
      }
    } else {
      for (const p of patterns) {
        const base = offsets.get(p.id) ?? 0;
        for (const pc of [...p.chords].sort((a, b) => a.startBeat - b.startBeat)) {
          const { lineId, slot } = anchorFor(pc.id, pc.mirrorId);
          records.push({ id: pc.id, chord: pc.chord, lineId, row: null, slot, startBeat: base + pc.startBeat, lengthBeats: pc.lengthBeats });
          seen.add(pc.id);
          if (pc.mirrorId) seen.add(pc.mirrorId);
        }
      }
    }

    for (const line of sec.lines) {
      for (const a of line.chords) {
        if (seen.has(a.id) || (a.mirrorId != null && seen.has(a.mirrorId))) continue;
        unplaced.push({ id: a.id, chord: a.chord, lineId: line.id, row: null, slot: a.slotIndex ?? null, startBeat: -1, lengthBeats: FALLBACK_CHORD_BEATS });
        seen.add(a.id);
      }
    }
    let tail = records.reduce((m, r) => Math.max(m, r.startBeat + r.lengthBeats), 0);
    for (const rec of unplaced) {
      rec.startBeat = tail;
      tail += rec.lengthBeats;
      records.push(rec);
    }

    // A slot that doesn't increase while beats do means the chord wrapped onto the next row.
    const byLine = new Map<string, ChordRecord[]>();
    for (const r of records) if (r.lineId) byLine.set(r.lineId, [...(byLine.get(r.lineId) ?? []), r]);
    for (const list of byLine.values()) {
      list.sort((a, b) => a.startBeat - b.startBeat);
      let row = 0;
      let prevSlot: number | null = null;
      for (const r of list) {
        if (r.slot != null && prevSlot != null && r.slot <= prevSlot) row++;
        r.row = row;
        if (r.slot != null) prevSlot = r.slot;
      }
    }

    const { chordsVisible: _chordsVisible, chords: _chords, lines, ...rest } = sec;
    const out: SectionV4 = {
      ...rest,
      startSec: cursorBeat * beatSec,
      lines: lines.map(({ chords: _lineChords, ...l }) => l),
      chords: records,
    };
    const localBeatsPerBar = patterns[0]?.beatsPerBar;
    if (localBeatsPerBar != null && localBeatsPerBar !== beatsPerBar) out.beatsPerBar = localBeatsPerBar;
    cursorBeat += lengthBeats;
    return out;
  });

  const { progression: _progression, ...restSong } = song;
  return {
    ...restSong,
    version: 4,
    meta: { ...song.meta, tempoSet: true, endSec: cursorBeat * beatSec },
    sections,
  };
}
