# Data model spec — one clock, one chord record (DRAFT, for review)

> **Built (2026-12-04): saved format v4**, a narrower version of this draft. See
> `src/lib/song-format.ts`. Each chord is stored once as `{id, chord, lineId, slot,
> lengthBeats}`; each lyric line carries its Chords-view grid (`beatsPerBar`, optional
> `lockedBeats` and `playBeats`); there is no `progression` and no `line.chords` in the file.
> Not adopted from this draft: stored `startBeat` (chords on a line are gap-free, so it is
> derived), stored section `startSec` / `meta.endSec` (section length still comes from its
> chords), and the `row` field (overflow rows are a display matter and aren't saved). In
> memory the store keeps its projections, rebuilt from `section.chords` after every edit.
> Older files still open; pre-v4 copies are kept and can be restored from Defaults.

Task E1 in `docs/ux-tasks.md`. Nothing here is built. Items marked **ASSUMED** are my
defaults where you haven't decided yet.

## Staging (revised after reading the store)

The store already treats `section.chords` as the single source of truth and regenerates
`line.chords` and the Arrange blocks from it (about 25 actions use the `SSOT_MODE`
marker). So "chord data in three places" is already managed: two of the three are
projections. Removing them is a rewrite of every chord action, and only pays off once
the Arrange screen is gone. So the work is staged, additive first:

1. **Additive (no reader rewrite).** `meta.tempoSet` and the tempo prompt (done).
   A derived section timeline computed from the existing blocks (the maths already in
   `migrateToV4`). Optional per-section length and time signature fields.
2. **Views and audio layer** (Lyrics, Chords, Record; audio strip across sections)
   built on the existing source of truth.
3. **Subtractive.** When Arrange is retired, delete the blocks and mirrors, and make v4
   the stored format. `migrateToV4` and its tests are ready for that step.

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
  tap-tempo dialog first, with "Use 92" as the quick exit. The dialog also shows the
  time signature, prefilled with 4/4 and optional to change. It never blocks.
- **Adds `endSec`.** Where the song ends. Defaults to the end of the last section.

### Section
- **Adds `startSec` (stored).** Sections are contiguous: a section runs from its
  `startSec` to the next section's `startSec` (the last one to `endSec`).
  **Length is derived, never stored.** That removes the "two numbers that can
  disagree" problem.
- **Adds optional `beatsPerBar` / `beatUnit`.** Overrides the song's time signature
  for this section only. Bars are measured from the section start, so a section can
  change meter without moving anything on the clock.
- Keeps type, label, colour, notes, key change, sound settings, `lines[]`.
- **Removes** `chordsVisible` (the chord row is always shown; later views decide emphasis).

### Lyric line
- Keeps `id`, `text`, `chordRowLen`.
- **Removes `chords[]`.** A line's chord row is computed from the section's chord records.

### Chord record (the only copy), in `section.chords`
```
{ id, chord (symbol + octave),
  lineId | null,      // which lyric line's chord row it sits on; null = a bar with no lyric
  row | null,         // overflow row of that chord row (0 = first); null if lineId is null
  slot | null,        // position within that row; null if lineId is null
  startBeat,          // from the section's start
  lengthBeats }
```
- Replaces today's `lyricsPlacement` + `progressionPlacement` pair, the `line.chords`
  copy and the Arrange `pattern.chords` copy (the ~80 lines of mirror syncing in
  `store/song.ts` go away).
- **Invariant:** within one line, ordering by (row, slot) equals ordering by startBeat,
  and rows are consecutive from 0. Found by migrating the real "Dream On" song: one
  line carries 9 chords across 3 overflow rows, with rows not necessarily starting at
  slot 0. Enforced when writing; covered by a test.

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
| Resize a section | Longer: later tags shift later. Shorter: later tags shift earlier (see open question 1 for wording) | stay at their beats | stays |
| Reorder sections | Durations kept; tags re-laid in the new order, starting at the first tag's time | travel with their section | stays |
| Drop a marker on audio at time *t* | The section containing *t* is split; new tag at *t* | chords before/after *t* stay with their half | stays |
| Delete a section | Later tags shift earlier | deleted with it | stays |
| Change BPM, **no audio exists** | Tags rescale so bar counts are kept | unchanged in beats | n/a |
| Change BPM, **audio exists** | User picks (see "Tempo change with audio") | follow the choice | follows the choice |
| Change time signature | Tags stay at the same seconds | user picks (see "Time signature change") | stays |

The effect to expect: after a reorder, a recorded verse sits under whatever section now
occupies its time. An explicit "move audio with this section" action can come later; it
is not the default.

## Tempo change with audio

Changing BPM while clips exist opens a dialog with two intents:

1. **Stretch my recordings to the new tempo.** The default. Every clip and section tag
   scales by `oldBpm / newBpm`, so audio, chords and sections stay aligned.
   - **Preview first.** Playback uses the browser's pitch-preserving rate change
     (`preservesPitch`), so nothing is rendered while the user is deciding.
   - **Bake on confirm.** An offline render replaces the clip's audio once, so it costs
     no memory or CPU afterwards. This needs a time-stretch library (WASM); the app has
     none today.
   - The original is kept for Undo for this session. After a reload, the baked version is
     all that remains (keeps storage use flat). **ASSUMED.**
2. **Fix the grid to match my recording.** For a mis-tapped tempo: audio and section
   tags stay put, only the BPM label changes, so chords re-time against the audio.

## Time signature change

Offered with a scope picker (whole song, or this section only). Seconds never change,
so audio and section tags never move. For chords, the user picks:

- **Rescale beats** (shrink or inflate by the signature ratio): chords keep their bar
  positions. Their seconds change, so with audio present this drifts against it.
- **Keep beats**: chords keep their beat values and bar lines move. Seconds are
  unchanged, so this is audio-safe. Chords can run past the end of their lyric line's
  chord row and continue onto an overflow row.

Default: *Keep beats* when audio exists, *Rescale beats* when it doesn't. **ASSUMED.**

## Markers and input latency

- A marker (tap during recording, or dropped on the waveform) snaps to the nearest beat,
  after subtracting the input latency, so the tap lands where the singer meant it.
- **Latency compensation is new.** The app has none today (only a "high latency mode"
  for Bluetooth playback). Plan: estimate from the audio context and input track, show
  the estimate in settings with a manual offset, and apply it to every new clip's
  `startSec` and to marker taps.
- **Fine sync:** each marker and clip gets a nudge control (small steps in
  milliseconds, with a beat-fraction mode) for manual alignment afterwards.

## Migration

- **Lyric-only sections** (no chords, so no time in the old model) get a guessed length:
  each lyric line is `beatsPerBar` bars, so 4/4 gives 4 bars per line and 3/4 gives 3.
  A stand-in until chords sit on the lyric rows; the user can resize it.
- **Every open path goes through `loadFromJSON`** (autosave, recents, `.zip` files,
  Drive, offline versions), so conversion happens in one place. The existing v1 and
  v2 upgrades run first, then `migrateToV4`.
- **Originals are never overwritten on open.** Conversion is in memory. The first save
  after an upgrade also keeps the pre-upgrade copy as a saved version, so a user can
  go back. `.zip` backups on the user's disk are untouched until they export again.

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

## Decisions (formerly open)

1. **Resize:** growing a section moves the next section later; shrinking moves it earlier.
2. **Stretch limit:** capped at ±25% with a warning beyond it (voice quality drops).
3. **Original recording:** a stretched clip keeps its original audio so it can be
   reverted at any time, including after a reload. Costs storage; the existing
   storage-quota warning covers it, and the original is dropped when the clip is deleted.
