import { clipEndSec, type RecTrack } from "@/store/recordings";
import { patternPlayBeats, type PatternBlock, type Section } from "@/store/song";

/**
 * Lyric-only sections had no time in the old arrangement. Guess a length from the
 * time signature: each lyric line gets `beatsPerBar` bars (4/4 -> 4 bars, 3/4 -> 3 bars).
 * A stand-in until chords are placed on the lyric rows.
 */
export const lyricOnlySectionBeats = (lineCount: number, beatsPerBar: number) =>
  Math.max(1, lineCount) * beatsPerBar * beatsPerBar;

export interface SectionSpan {
  sectionId: string;
  startBeat: number;
  lengthBeats: number;
  startSec: number;
  endSec: number;
}

/** Contiguous section spans on the clock, derived from Arrange blocks (or a guess for lyric-only sections). */
export function sectionTimeline(
  sections: Section[],
  progression: PatternBlock[],
  meta: { bpm: number; beatsPerBar: number },
): SectionSpan[] {
  const beatSec = 60 / meta.bpm;
  let cursor = 0;
  return sections.map((sec) => {
    const patterns = progression.filter((p) => (p.sectionId ?? p.id) === sec.id);
    const lengthBeats = patterns.length
      ? patterns.reduce((n, p) => n + patternPlayBeats(p), 0)
      : lyricOnlySectionBeats(sec.lines.length, meta.beatsPerBar);
    const span = { sectionId: sec.id, startBeat: cursor, lengthBeats, startSec: cursor * beatSec, endSec: (cursor + lengthBeats) * beatSec };
    cursor += lengthBeats;
    return span;
  });
}

export interface SectionClipRef {
  trackId: string;
  trackName: string;
  color: string;
  clipIndex: number;
  blobId: string;
  startSec: number;
  endSec: number;
}

/** Clips that overlap a section's stretch of the clock. Audio never moves with sections, so this is just a lookup. */
export function clipsOverSection(span: { startSec: number; endSec: number }, tracks: RecTrack[]): SectionClipRef[] {
  const out: SectionClipRef[] = [];
  for (const t of tracks) {
    t.clips.forEach((c, clipIndex) => {
      const end = clipEndSec(c);
      if (end > span.startSec && c.startSec < span.endSec) {
        out.push({ trackId: t.id, trackName: t.name, color: t.color, clipIndex, blobId: c.blobId, startSec: c.startSec, endSec: end });
      }
    });
  }
  return out;
}

export function fmtTimecode(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}
