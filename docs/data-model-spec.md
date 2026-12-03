# Data model spec — one clock, one chord record (DRAFT, for review)

Task E1 in `docs/ux-tasks.md`. Nothing here is built. Items marked **ASSUMED** are my
defaults where you haven't decided yet.

## Principles

1. **The master clock is seconds.** BPM and time signature (project settings) convert
   beats to seconds and back. They must be set before recording.
2. **Audio is locked to the clock.** A clip's `startSec` never changes because of an
   edit to sections, lyrics or chords.
3. **Sections are bookmarks (tags) on the clock.** Moving or resizing a section moves
   the tag, its lyrics and its chords. It never moves audio.
4. **One record per fact.** Every chord exists once. Anything else (a line's chord
   row, a chord-view bar grid, playback events) is computed from it.

## What changes

### Song meta
- Keeps `bpm`, `beatsPerBar`, `beatUnit`.
- **Adds `tempoSet: boolean`.** False for a new song until the user taps or types a
  tempo. Pressing Record (or placing a section marker on audio) while false opens the
  tap-tempo dialog first, with "Use 92" as the quick exit.
- **Adds `endSec`.** Where the song ends. Defaults to the end of the last section.

### Section
- **Adds `startSec` (stored).** Sections are contiguous: a section runs from its
  `startSec` to the next section's `startSec` (the last one to `endSec`).
  **Length is derived, never stored.** That removes the "two numbers that can
  disagree" problem.
- Keeps type, label, colour, notes, key change, sound settings, `lines[]`.
- **Removes** `chordsVisible` (the chord row is always shown; later views decide emphasis).

### Lyric line
- Keeps `id`, `text`, `chordRowLen`.
- **Removes `chords[]`.** A line's chord row is computed from the section's chord records.

### Chord record (the only copy), in `section.chords`
```
{ id, chord (symbol + octave),
  lineId | null,      // which lyric line's row it sits on; null = a bar with no lyric
  slot | null,        // display position in that row; null if lineId is null
  startBeat,          // from the section's start
  lengthBeats }
```
- Replaces today's `lyricsPlacement` + `progressionPlacement` pair, the `line.chords`
  copy and the Arrange `pattern.chords` copy (the ~80 lines of mirror syncing in
  `store/song.ts` go away).
- **Invariant:** within one line, slot order equals startBeat order. Enforced when
  writing, covered by a test (extends `chord-invariant.test.ts`).

### Removed
- `progression: PatternBlock[]` and all Arrange block types (116 reads in 15 files).
- "Bars restart at every block" logic in `arrangement.ts`. Bars come from the section
  start and the time signature.

### Unchanged
- `RecClip` / `RecTrack` / takes (`startSec`, trims, gain). Already seconds.
- Chord symbols, key-change objects, per-section sound settings.

## Operations (what each edit does to the clock)

| Edit | Sections | Chords | Audio |
|---|---|---|---|
| Add section | Inserted **after the focused section**; later tags shift later by its length | n/a | stays |
| Resize a section (longer or shorter) | Later tags shift by the difference (**ASSUMED**: ripple) | stay at their beats | stays |
| Reorder sections | Durations kept; tags re-laid in the new order, starting at the first tag's time | travel with their section | stays |
| Drop a marker on audio at time *t* | The section containing *t* is split; new tag at *t* | chords before/after *t* stay with their half | stays |
| Delete a section | Later tags shift earlier | deleted with it | stays |
| Change BPM, **no audio exists** | **ASSUMED**: tags rescale so bar counts are kept | unchanged in beats | n/a |
| Change BPM, **audio exists** | Tags stay at the same seconds | keep their beat positions, so their seconds change | stays; user is warned first |

The effect to expect: after a reorder, a recorded verse sits under whatever section now
occupies its time. An explicit "move audio with this section" action can come later; it
is not the default.

## Migration

- Saved format version bumps. Old versions stay readable; only the new one is written.
- For each section: merge chord data (prefer `section.chords`; fall back to
  `line.chords` / `pattern.chords` when missing), then derive `startSec` from the
  existing section spans (`buildArrangement`) converted with the song's BPM.
- `tempoSet` = true for every existing song (they already have a tempo).
- Covers: localStorage autosave, recents library, zip backups, Drive projects, and the
  `dreamon-song.json` test fixture.

## Verification

- Round trip: old fixture → migrate → every chord, lyric, section and clip appears
  once, in the same order and at the same time.
- Re-point existing tests (`chord-conservation`, `chord-invariant`, `overflow-*`,
  `flex-blocks`, `block-locking`) to the new record; delete tests that only describe
  blocks.
- New tests: reorder keeps audio time; resize ripples tags only; marker split;
  BPM change with and without audio.

## Open questions

1. Resize ripples later tags, or shrinks the next section? (**ASSUMED**: ripple.)
2. Markers snap to the nearest beat by default? A free-tempo voice memo drifts off the
   grid, so this should be a toggle. (**ASSUMED**: snap on, with a toggle.)
3. BPM change with audio present: warn and keep audio in place (**ASSUMED**), or offer
   to stretch the audio?
