# UX Task List — Lyrics & Chords Friction

Source: `docs/ux-test-2026-12-friction.md` (findings) plus the design decisions made
in discussion. Goal: **fewest taps, clear signifiers, no ambiguity** for
(1) writing lyrics, (2) revising lyrics, (3) adding chords, (4) changing/testing
progressions.

Legend: ⬜ todo · 🟡 in progress · ✅ done · 💬 needs discussion
Check this file before starting UX work. Tick items off and add new decisions here.

---

## A. Quick wins (decided)

- ✅ **A1 Chord row on by default.** `getSectionChordsVisible` (`store/song.ts`) returns
  true unless the user hid it. A section the user hid stays hidden. (Report 3.2)
- ✅ **A2 New song opens straight into writing.** Remove the "Write Lyrics" empty card.
  Show Verse 1 with one line, placeholder "Start writing…", caret already focused.
  Verify on a real iPhone that the keyboard opens (report 1.3).
- ✅ **A3 Tutorial off by default.** Keep "Turn on Tutorial" in the menu and add
  "Show me around" on the Help page (done; the persisted store key was bumped to v3 so
  everyone starts with it off). Still open: return focus to the lyric line after
  Skip (report 1.1).
- ✅ **A4 Bug: Undo after transpose undoes two steps.** Enter C Am F G, transpose +2,
  Undo → C Am F. The last chord add and the transpose are merged into one undo
  step. Add a regression test. (Report 4.2)
- ✅ **A5 Chord Edit suggestions are in-key alternatives**, not variations of the same
  chord (Em, F, Dm… for Am in C). Label the action **Replace**. Preview in
  context (previous → candidate → next). (Report 4.1)

## B. Section & block model (decided, details in discussion)

- ✅ **B1 Section look.** Remove the saturated grey/tinted header. One light tint
  fill for the whole section (header + lines), from the section colour; default
  is a very light paper shade. Replace the ♪ icon with a **drag handle** that
  reorders the section. (Done: header is transparent, whole section has one light
  tint, grip handle drags to reorder by dropping on another section. Tints doubled in
  saturation on 2026-12-04 at the user's request.)
- ✅ **B2 Add after the focused section.** The Add action inserts the new section
  after the section that holds the caret, or at the end if none. The active section
  gets a subtle **blue** highlight so the landing spot is visible. No implicit
  splitting of a section.
- ✅ **B3 `/` menu (keyboard).** On an empty line, `/` opens a menu at the caret:
  ↑/↓ to move, Enter to commit, or type to filter ("chorus"); an unmatched name
  becomes a custom section. Keyboard only; mobile uses the toolbar.
- ✅ **B4 Rename "Add Lyrics Section" → "Add".** It expands into a toolbar with the
  section types, and leaves room for other things later.
- 🟡 **B5 Floating toolbar: one Add + one Edit.** Step 1 done: bottom bar is Record · Edit · Add; Edit acts on the blue-highlighted section (type, colour, up/down, duplicate, two-tap delete) and does not steal focus from the lyric line. Step 2 done: key change, sound, the notes toggle and naming a custom section (Custom… / Rename…) are in the Edit panel; the section header keeps the Notes toggle only when the section has notes, and the rename pencil is gone. The Chords view's ⋮ menu keeps its own copies until E7 reflows that view. Edit for selected lines / a chord comes with C1 and the chord work. Edit shows what it targets by a
  **blue highlight** on the section / selected lines / chord, not by text. Move the section ⋮ menu items
  (move, change type, duplicate, colour, key change, sound, delete) into the Edit
  side of the toolbar. Trial it and compare with the menu. Toolbar buttons must not
  steal focus from the lyric field. (Report 3.4, 3.5)
- ✅ **B6 Explicit "Split section here"** as its own item in the Edit panel; splits at the line you are on, never implied by Add.

## E. Views rework — replaces Arrange mode (decided, not built)

Context: writers may record first and write later, and nobody uses Arrange's chord
blocks. One song, three layers (lyrics, chords, audio), shown on the same section
cards. The user picks which layer is maximized; the other two get partial controls.

- ✅ **E1 Data model rewrite (foundation).** Saved files are now v4: each chord is stored
  once (`{id, chord, lineId, slot, lengthBeats}`), each lyric line carries its Chords-view grid
  (bar size, locked length, crop), and the lyric-row copies and Arrange blocks are no longer
  written. Chords on a line play back to back, so their beat positions are derived, not stored.
  v1–v3 files (autosave, library, zips, Drive, offline versions) still open: v4 is expanded into
  the old shape and goes through the same validation and repairs. Backup: the first time a
  pre-v4 song would be overwritten (the autosaved song, or a library song), its old copy is kept
  in a separate store; Defaults → "Copies from before the file update" lists them with Open and
  Download. Fixed on the way: v1 files loaded every chord twice. Code: `src/lib/song-format.ts`,
  `src/lib/song-backup.ts`, tests in `src/test/song-format.test.ts` (Dream On and the tester
  song round-trip to an identical in-memory song and playback). Decision: in memory the store
  still keeps the two projections (rebuilt from `section.chords` after every edit); removing
  them means rewriting ~300 readers for no visible change, so it is not planned. The Chords
  view's per-line blocks became its bar grid rather than going away (E4). Section start times
  stay derived from their chords (no stored `startSec`).
- ✅ **E11 Tempo gate.** New songs start with `tempoSet: false`; the first Record opens
  a tap-tempo dialog (tap pad, time signature, one-tap "Use 92 BPM and record").
  Older saves count as set.
- 🟡 **E2 View switcher: Lyrics · Chords · Record** replaces "Write and Record /
  Arrange". Step 1 done: the header has the three-way switch on the existing screens
  (Lyrics = Write; Chords = Arrange chord editor; Record = Arrange timeline, one at a
  time). Landing is now a blank paper page with the logo top-left and three CTAs (Write · Jam · Record); a CTA fades the page out over 2 s, revealing the editor in that view (Jam opens the jam canvas first, then lands in Chords view). Still open: partial layers per view
  (E3 to E5), Sort mode and Arrange banner removal.
- ✅ **E3 Lyrics view** = today's Write. Notes stay a child of the section and are
  **only visible in this view**. The per-section Chords toggle goes away (chord row
  is always the partial layer). Partial chord controls: add by typing, in-key swap,
  delete, move.
- ✅ **E4 Chords view.** Built: it is the existing chord editor (beat length, resize, JAM, progressions, Spice, format, octave/bass, sound, key change) with the saturated header removed, notes removed, and the audio strip added; each block already shows its lyric line as reference. The lyric reference is now dimmed: italic lyric font at 60 % with a thin rule on its left, wrapping in full rather than cut off, and not selectable. Not done: regrouping its toolbar (the E7 button layout, parked). Chord row maximized: beat length, drag-resize, JAM, Browse
  progressions, Spice, Format chords, octave/bass, sound for this section, key
  change, add bar. Lyrics shown dim as reference.
- ✅ **E5 Record view.** Takes list (with star, rename, detect chords) moved here from Lyrics view; the ruler now uses the same section timeline as the audio layer. Multitrack editor (tracks, clips, takes, overdub, section
  ruler). Takes list lives here only.
- ✅ **E6 Audio layer in Lyrics/Chords.** Recording in any view keeps the take and also lays a copy on the first track (end of existing audio). Each section shows a chip per clip crossing it with start–end timecode; tapping opens Record view (does not yet select that clip). Whole-section granularity (O3). Audio keeps its timeline position. Each
  section card shows the clips that cross it as a layer, with a small start–end
  timecode label. Tapping it opens Record view with that clip selected.
- ✅ **E8 Latency compensation.** Takes recorded over backing in Record view are trimmed by the device's round-trip delay (output + base latency from the audio context, plus the mic's reported latency) and a manual adjustment in Defaults ("Recording delay adjustment", −200 to 500 ms, per device). The per-track nudge stays for one-off fixes. There is no marker-tap feature in the app yet, so nothing to apply it to there.
- ✅ **E9 Audio stretch.** Built: Stretch button on a selected clip (Record view), speed slider 75–125 % with a warning past ±15 %, pitch-preserving, baked offline on Apply and always from the untouched original, Revert restores it (the original stays in storage, also after reload). The engine (`@soundtouchjs/core`, pure JS) is loaded by dynamic import on first Apply, so it is not in the main bundle. Decision: tried the WASM Signalsmith engine first; its AudioWorklet never became ready in the test browser here, so I could not verify it. Stretch by drag: a selected clip has a stretch grip (↔, bottom right). Dragging it changes the clip's length while keeping its start, snaps the end to beats (Shift skips snapping), stays within ±25 % of the original, shows the speed while you drag, and bakes on release. The trim handles still trim. Fit to bars: the Stretch popover offers "Fit N bars" when a whole number of bars is within the limit.
- ✅ **E10 Time signature per section**, with the rescale/keep-beats prompt. Set it from the Edit panel's Time row (the song-wide picker stays in Song attributes). A section whose signature differs from the song shows it next to its name. Playback uses each section's beats per bar; the beat unit is still song-wide, so 6/8 in one section of a 4/4 song is counted as six beats rather than two dotted beats.
- 🟡 **E7 Cleanup.** Done: Sort mode removed (the grip handle replaces it, with edge auto-scroll, in both Lyrics and Chords views), Arrange banner text removed, Tempo block removed from the main menu (the Key·Time·BPM pill has it), Chords view opens straight into the editor (no "Add Chords" card). One chord toolbar in Lyrics view: tapping a chord opens the bottom toolbar, which now has Edit, Duplicate and Spice (the inline action row is gone). The Chords view now works the same way: tapping a chord opens that toolbar, with Edit in it, and the pencil overlay is gone. The menu has an Appearance group (dark mode, pattern, mask, tint); the instrument preset and the Sound panel sit at the top of the Chords view. Still open: reflowing the toolbar's buttons per view (parked by the user until everything else is built), and the Help page still describes the old Sound menu (Help wording parked).
  Original item: One chord toolbar (drop the older floating one), one takes
  list, remove Sort mode and the Arrange banner, remove BPM controls from the main
  menu, move Sound and background pattern into Menu → Appearance / Chords view.
- ✅ **O1 resolved — master clock is seconds.** BPM and time signature convert beats
  to seconds. They must be set before recording; if not set, Record opens a tap-tempo
  dialog first.
- ✅ **O2 resolved — sections are bookmarks.** Moving or resizing a section never
  moves audio; sections move around the audio by timecode.
- ✅ **O3 resolved — audio inside a section.** Lyric lines stay without time; the strip still
  marks the whole section. A section's Play button starts playback at the section's place
  on the clock, and audio that overlaps it plays from that timecode (mid-clip if the clip
  began earlier). Works for sections with no chords too; the button shows Stop while it plays.
- ✅ **O4 resolved — resize:** next section shifts later when this one grows, earlier when it shrinks.
- ✅ **O5 resolved — tempo change with audio:** dialog offers stretch (preview, then bake) or fix-the-grid.
- ✅ **O6 resolved — markers** snap to the nearest beat with input-latency compensation, plus a fine nudge control.

Spec for E1: `docs/data-model-spec.md` (draft; see its "Built" note for what shipped).

### Revised build order

1. B1 section look + drag handle (independent of the rest).
2. E1 in stages (see spec "Staging"): additive timeline fields first, mirrors and
   Arrange blocks removed last, once Arrange is retired.
3. E2 view switcher with E3 and E5 (mostly existing screens moved), then E4.
4. E6 audio layer once O1 to O3 are settled.
5. B2/B4/B5 Add/Edit toolbar per view, B3 `/` menu.
6. C1 to C3 row selection and move flow (simpler after E1: a line and its chords
   are one set of records).
7. E7 cleanup, D-items.

## C. Multi-line selection and moving lines (decided, details in discussion)

- ✅ **C1 Row selection (Notion-style block selection).** Inside a line, normal text
  selection. Esc or dragging past the edge selects whole lines; Shift+↑/↓ extends;
  on mobile long-press then tap more. Lines and chord rows are selected as pairs
  (line A, chord A, line B, chord B). Built: Esc on a line selects it, Shift+↑/↓ extends, ↑/↓ moves, Enter edits, Delete removes; section menu "Select lines…" shows checkboxes for touch. Now also built: dragging a text selection (mouse) out of its line switches to selecting whole lines from there to the line under the pointer; on touch, a long press selects the line, and taps on other lines add or remove them while selecting (no keyboard pops up); selection, Shift+↑/↓, copy, cut, delete, paste and Move all work across sections, in song order. Clicking into a line to type ends the selection. While lines are selected, the page gets extra room at the bottom so the last lines can scroll above the selection panel.
- ✅ **C2 Typed clipboard.** Cut, copy and paste lyrics only, chords only, or both,
  so chords can be separated from their lines and the reverse. Pasting **both**
  inserts new lines after the target line.
- ✅ **C3 Move lines flow.** Section menu → select lines with checkboxes → "Move" →
  scroll to the destination → tap a row's drop zone → the lines land after it.
  Needs a "top of section" drop target. (Report 2.1)

## D. From the report, not yet discussed

- 🟡 **D1 (Lyrics side built; Chords-view beat positions unchanged) Chords aren't tied to words**: two anchors per chord. Chords view = time (beat), authoritative, gap-free unless the user leaves a bar empty. Lyrics view = secondary anchor on a word and character offset, set by when it is sung, and it follows text edits. Reordering in one view no longer reorders the other. Built: each lyric-row chord has a text position (`section.chordTextPos`, a character offset), snapped to word starts. Chips sit over their word, tapping the row picks the nearest word, chords added in a run step along the words, chips drag along the line, the toolbar arrows step word to word, and positions follow text edits. Chords with no stored position spread over the words in order. A chord can also sit before the first word (the lyric indents to make room) or after the last word (it stays at the end as the line grows). Not built, by decision: syllable placement; when chips would crowd, the line's word spacing opens up (up to 24 px); chords stacked on one word still sit side by side. Bulk entry (presets, Nashville numbers) still needs rearranging by hand. Moving a chord past another in Lyrics view reordering Chords view is intended (it is how composers reorder). Original note: (chords sit on a fixed grid). Biggest
  ambiguity in the app. (Report 3.1)
- ✅ **D2 Chord chips are 19×28 px.** (touch target now 42×44; tapping beside the chip counts.) Enlarge the hit area to ≥44 px. (Report 3.3)
- ✅ **D3 Chord picker labels.** "Line" not "Block" everywhere; Bass and Octave labelled; one Add in JAM (the # key); JAM lists the line's existing chords; JAM exits with the same amber Done as Type; Add moves JAM on to the next line.
  button in JAM. Show the line's existing chords in JAM. Same exit button (Done)
  in both modes. Go to the next line after Add. (Report 3.4, 3.5)
- ✅ **D4 Spice reachable from Write** (Spice action on a tapped chord) (chip action bar and section menu), not only
  from Arrange. (Report 4.3)
- ✅ **D5 Key vs Transpose wording.** Apply live, no "Save Settings", hint "Moves all
  chords". (Report 4.4)
- ✅ **D6 Arrange leftovers.** The banner wording is gone with the banner; the Chords view shares the Lyrics view's page padding under the sticky bar.
- ✅ **D7 Small ones.** "Rhymes" button is labelled; the tagline dots stay with their chips; paste drops the trailing empty line. ↑/↓ already move between lines at the line edge, so that stays.
- ✅ **D8 Coach marks** drop below their anchor instead of covering the Song Title field.

## Decisions log

| Date | Decision |
|---|---|
| 2026-12-03 | Add inserts after the focused section; splitting is a separate explicit action |
| 2026-12-03 | `/` menu is for keyboards; mobile uses the Add toolbar |
| 2026-12-03 | Moving lines uses select-with-checkbox, then tap a drop zone (not long-press drag) |
| 2026-12-03 | Chord alternatives are in-key, not variations of the same chord |
| 2026-12-03 | Paste inserts both (lines + chords) as new lines after the target line |
| 2026-12-03 | Edit target is shown with a blue highlight, not text |
| 2026-12-03 | Build the move-lines flow first, then judge signifiers/hints from use |
| 2026-12-03 | Arrange mode is replaced by three views: Lyrics, Chords, Record; the user picks one to maximize |
| 2026-12-03 | Audio keeps its timeline position and shows as a layer across sections, with start/end timecode |
| 2026-12-03 | Notes are a child of the section and exist only in Lyrics view |
| 2026-12-03 | Chord data is rewritten to one record per chord, whichever UI is built |
| 2026-12-03 | Master clock is seconds; BPM/time signature must be set before recording (tap-tempo dialog if unset) |
| 2026-12-03 | Sections are bookmarks on the clock; moving/resizing a section never moves audio |
| 2026-12-03 | Tempo gate also shows time signature (optional, default 4/4); per-section time signature allowed, clock stays seconds |
| 2026-12-03 | Tempo change with audio: stretch with preview, bake on confirm (plus "fix the grid" option) |
| 2026-12-03 | Markers snap to nearest beat with latency compensation; fine nudge for manual sync |
| 2026-12-03 | Time signature change offers rescale or keep-beats for chords |
| 2026-12-03 | Chord row visible by default; tutorial opt-in; new song starts with "Start writing…" |

| 2026-12-04 | D1: lyric position is a secondary anchor; the Chords view beat position is the authority |
| 2026-12-04 | E7: keep the bottom chord toolbar as the one toolbar, driven from Edit; drop the inline action row |
| 2026-12-04 | E9: stretch engine loads on first use (dynamic import), bakes from the original |
| 2026-12-04 | E10: a section stores a time signature only when it differs from the song's; changing the song's clears the overrides |
| 2026-12-04 | B5: the header keeps the Notes toggle only for sections that have notes; naming a custom section lives in Edit (Custom… / Rename…) |
| 2026-12-04 | E7: instrument preset and Sound panel live at the top of the Chords view; dark mode joins the background settings under Appearance |
| 2026-12-04 | E9: the stretch grip snaps to beats and keeps the clip's start; the trim handles keep trimming |
| 2026-12-04 | C1: a line selection can span sections; clicking into a line to type ends it |
| 2026-12-04 | O3: a section's Play starts at the section's start on the clock; overlapping audio plays from that timecode |
| 2026-12-04 | E1: saved format v4 (one record per chord, grid per line); in-memory projections stay; pre-v4 copies kept and restorable |
| 2026-12-04 | D1: no syllable placement; a chord can sit before the first word or after the last word of a line |
| 2026-12-04 | Section colour tints at twice the chroma (light and dark); header fills unchanged |
| 2026-12-05 | Chords view: Spice is a dropdown under each line's chord block, and each section has Pad, Bass and Drums dropdowns under its blocks; each shows its current setting and opens to the controls. Lyrics view keeps the Spice sheet; the section Sound sheet remains for Lyrics view |
| 2026-12-05 | Chords view: Spice and Sound are two cells in one row under Add block; the open one spans the full width and only one is open at a time. Spice acts on the line holding the selected chord, else the first line with two or more chords |
| 2026-12-05 | Chord input: a Nashville number can carry a chord suffix (2m7 = Dm7 in C, 5M9 = Gmaj9); suffixed tokens are separated by spaces |
| 2026-12-05 | Chords view: every line has a + button at the right of its block; the "Add block" and "Add chords" placeholders are gone. Chords flow onto the next line (or a new line) when a line is full: its lock, else the section's bars per line (section menu; default from Defaults, 4). Spills go to the next line with room, else a new empty lyric line |
| 2026-12-05 | Chords view: tapping a line or a chord focuses that line (ring); a focused line shows Spice and, with a chord selected, Edit chord under its block. Spice leaves the section row and the bottom toolbar's pencil is removed; Sound stays as the section row |
| 2026-12-05 | Chords view: the tapped section gets the same blue focus ring as in Lyrics view (also when one of its lines or chords is focused); the selected chord gets a stronger ring and halo |
| 2026-12-05 | Focus states shared across views: a focused lyric line gets a ring and its Spice / Edit chord buttons; selected chords (Lyrics and Chords) and the selected recording clip get an amber halo. The same pattern is meant to carry contextual actions for other elements |
| 2026-12-05 | Chords view: consecutive lines of the same length (beats and bars) share one card; Spice opens full width directly under the focused line's chords. Lyrics view: selecting a chord also highlights its section |
| 2026-12-07 | Drum groove editor: tap an empty step to add a hit, tap a hit to remove it; a velocity slider under the grid sets the latest added hit (1–9, stored as `stepVelocity` beside `custom`). Hits you edit always play (level 1); untouched built-in steps keep their density levels |
| 2026-12-07 | Bass: "Edit bass line" opens a tracker-style sheet (one bar of steps: note in semitones from the chord root, length in steps, velocity 1–9) with a piano roll above it; tapping the roll writes the same numbers. The edited bar repeats from every chord change and replaces the pattern preset (`BassSettings.custom`); picking a preset clears it |
| 2026-12-08 | Bass roll and sheet label rows with the note name and Nashville number (.5 = the semitone between, minus = below the root), for a chord you pick from the song. In the groove and bass editors the play button solos that part on a loop, with a boxed playhead on the playing column; edits are heard on the next pass |
| 2026-12-08 | Sound panel: Blend slider (Envelope section) for ambient pads. It stretches attack and release (toward 1.8 s / 4.5 s), lets each chord ring up to 1.5 beats into the next one's attack, and raises the voice cap from 20 to 32. Shared pitches are crossfaded by the existing re-strike handling. Bass legato and ambient presets are not done yet |
| 2026-12-08 | Section Sound dropdown: each part (Pad / Bass / Drums) shows two shortcut chips on the accordion itself (Sound or Kit, and Pattern / Bass line / Groove) that open just that quick control; the open accordion is a bento grid: quick tiles (sound, groove with Edit and preview), then a "More" tile with the remaining controls |
| 2026-12-08 | Chords view: the per-block trash button is gone. The bottom bar now has Edit in Chords view too; it holds section actions (type, time signature, notes, colour, move, duplicate, delete section) and Delete line for the focused line. Key change, Sound and Rename stay Lyrics-only |
| 2026-12-08 | The song title row's options menu is gone; Format chords and Collapse/Expand all sections live in the Song settings popover, which is now 80% of the window wide (max 1200px) with two columns on wider screens |
| 2026-12-08 | The key / time / bpm pill is itself 80% of the window wide (max 1200px). The bottom bar's Add (section) button is removed in Chords view, which has its own Add Section |
| 2026-12-08 | Lyrics spacing follows chord sheets (Ultimate Guitar): lyrics keep natural word spacing and chords sit over their word; only chips that would touch push apart, by their real widths. Word gaps open up only when a chord would land more than ~12px past its word, and by at most 8px (was a fixed 46px chip gap and up to 24px word spacing) |
| 2026-12-08 | The chord toolbar (Lyrics and Chords views) gains a Root / Type / Ext row on top: three rolodex columns (drag or scroll up/down, arrow keys, or the dropdown arrow). Root shows the note and its Nashville number (.5 = semitone above). It replaces the Edit chord buttons under a focused line/block; it is greyed out for multi-chord selections. Chords after a key change are shown and numbered as they sound. Double-click / long-press still opens the typed chord picker |
| 2026-12-08 | Chords view: each line has Pad / Bass / Drums clip lanes under its chords (`Section.layerClips` by line id, in bars). A lane without clips follows the section on/off (dashed); tapping an empty lane switches the part on for that line, tapping a gap adds a one-bar clip, a selected clip has drag handles (snap to bars), Split, Leave out bar N, Remove and Follow section. Clips play even when the part is off for the section; held notes are cut around gaps |
| 2026-12-08 | Layer clips: Split / Leave out bar buttons replaced by a Split clips tool in the Chords view Edit menu (tap a clip at a bar line to cut it; a Done bar ends it). Edit menu also has Section layers, and the Chords view toolbar has Layers for the whole song: per part, play on every line, leave out everywhere, or follow section settings. Duplicating a section copies its clips |
| 2026-12-08 | Layer clips show grips on both edges of every clip (drag one to resize; it selects the clip), lanes are 28px tall with 8px between them for touch |
| 2026-12-08 | Lyrics chords start over their word and keep a fixed 4px gap: short words keep their chords snug, a long chord takes room past its word, and the lyric line never stretches (word spacing removed; replaces the 12px / 8px rule above) |
| 2026-12-08 | Chord edit menu uses the bento layout everywhere: centered over the bottom bar on phones / tablets; docked as the right side panel on desktop (≥1024px), with an In key palette to swap the chord. On desktop it replaces the brown Edit Chord picker — double-click, long-press and right-click on a chord open the panel; the brown picker remains for adding chords |
| 2026-12-08 | The docked chord edit panel starts under the header banner (Lyrics / Chords / Record) while it is on screen, and the chord edit menu has a darker brown tint (paper shade mixed with cocoa) on both phone and desktop |
| 2026-12-09 | Chord blocks in Chords view always show a grip on their right edge (drag to change length in half beats; highlighted when the chord is selected), matching the layer clip grips |
| 2026-12-09 | Sound layers: when a lane is focused, a small options button appears right of it, under the add-chord (+) button; it expands that part's Sound / Groove / More dropdown directly under the lane |
| 2026-12-09 | Chord text one size larger (Lyrics chips text-sm, Chords view blocks text-base); section header names are heavier (800) and full ink |
| 2026-12-09 | Lyrics view: the rule under a lyric line is invisible until the line is focused (chord or lyric), then fades in at full strength |
| 2026-12-09 | Sections align left (notebook style) in Lyrics and Chords views; the desktop side panel no longer narrows the header banner, only the content under it |
| 2026-12-09 | Chord edit menu: header reads "Edit Chord"; two titled groups, Chord Type (Root / Type / Ext rolodex, wider Root with a maj / min / dim label for the scale degree, plus the coloured chords in key) and Select and Move (select strip, move pad, length, octave, delete). On phones the page scrolls so the chord being edited stays above the menu |
| 2026-12-09 | Song title, liner notes, key / time / bpm pill and the Record (timeline) view are left-aligned in every view, like the sections |
| 2026-12-09 | The In key chord blocks are removed; the Root rolodex rows carry their colours instead (diatonic roots tinted by the chord's root and quality, other notes plain) |
| 2026-12-09 | Tablet and up (768px+) no longer open the old brown Edit Chord picker for existing chords: click, double-click, long-press and right-click all use the chord menu (the second click of a double-click is ignored so the picker can't replace it), and the menu's typed-chord pencil is phone-only |
| 2026-12-09 | Liner notes and the key / time / bpm settings pill sit side by side (one row, two columns) under the song title at every screen size |
| 2026-12-09 | Chords view: chord length grips show only on a selected / focused chord. The Instrument dropdown, Sound button (icon only) and Layers (now "Instr. Layers") share one tinted box |
| 2026-12-09 | Sound panel is titled Sound Settings, "Master volume" is Volume Mixer, the Pad / Bass / Drums tabs have more space above them, and row headers (Sound, Bell ↔ Tine, …) are bold |
| 2026-12-09 | Lyrics move arrows (←/→) now move a chord one place per press: a chord in the way is swapped with (so 4 → 3 → 2 → 1 in order), otherwise it steps to the next word; previously chords passed several neighbours at once and a press could look like nothing happened |
| 2026-12-09 | The navbar menu is now paged: Menu lists Project Settings, Sound, App Settings and Appearance as rows with arrows; each opens its own sub page inside the same panel with a back arrow. Sound settings (volume mixer, Pad / Bass / Drums) live in the menu's Sound page as well as the Chords view Sound button |
| 2026-12-09 | Menu root cards surface quick controls instead of subtext: Project (Save, Load, Export), Sound (Pad/Bass/Drums toggles, master volume), App (Help, Defaults, Explore Chords), Appearance (Dark mode, Tint). Card header still opens the sub page. |
| 2026-12-09 | Liner notes get the recessed paper-shade fill (matches the settings pill). Sound-layer clips show a small pulsing play icon beside the part name while that line plays. Lyrics/Record lines show a read-only stripe (4px lanes, 4px gaps, part colours) mirroring the Chords-view layer clips; hidden when a line has no layers. |
| 2026-12-09 | Layer stripe moved to sit directly under each line's chord row (above the lyric text); liner notes field now uses the same flat pill fill as the song settings pill. |
| 2026-12-09 | Layer stripe removed from Lyrics, shown in Record view (per section, across its lines). Existing chords always open the chord menu on every screen size (double-tap, long-press, context menu, Chords view), so the old picker/editor only appears for adding chords. Rolodex swipe distance +50%. Chord Octave uses the same −/value/+ control as Length (range 2–6). |
| 2026-12-09 | Recording counts in one bar of metronome clicks first (Record Voice waits out the bar before the mic starts; track recording trims it off the take). Toggle "Count-in before recording" in Sound Settings, on by default, saved with the metronome settings. |
| 2026-12-09 | Added a "Finger snap (vintage R&B)" drum kit and a "Vintage R&B (snaps)" groove (snaps on 2 and 4, soft kick, swung hats). Record view: take cards are the drag source for tracks (grip handle; separate tray removed), star sits right of the take name, Convert to Chords lives only in the take options menu, detected chords render inside the take card. The Chords tab/view is now labelled Sounds. |
| 2026-12-10 | Song settings panel no longer uses 80% of the screen width: it matches the section column (same left edge and width) on every screen size. |
| 2026-12-10 | Title, liner notes and song-settings pill now sit in the same column as the sections (3 of 5 columns on tablet/desktop), so the group never runs wider than the section below. |
| 2026-12-16 | Song settings opens as a full-screen page below 768px (title and Done pinned in a header, body scrolls, safe-area padding) because the popover ran past the bottom of small iPhones and Done could not be reached. Larger screens keep the popover. `npm run test:e2e` runs a Playwright smoke test (iPhone SE, iPhone 15, Pixel 7) that fails if a Done button is off-screen. |
| 2026-12-16 | Add Chords suggestion chips (focused chord editor): the speaker button auditions the chord, tapping the chip itself adds it (or replaces, when editing). The plus / swap icon is gone, matching the chord picker sheet. |
| 2026-12-16 | Add Chords (Type view) gets a Root / Type / Ext rolodex, the same three wheels as the Edit Chord menu, with an "Add <chord>" confirm button. The first turn of a wheel writes the chord into the lyric row (or progression block), and further turns rewrite that same chord, so the notes view follows the wheels. Add keeps it and moves the cursor on to the next slot; Close drops a chord that was not confirmed. The Jam/Type toggle now sits left, next to the "Add Chords" title, and the exit button in both Jam and Type is **Close** (was Done; supersedes the D3 wording). |
| 2026-12-16 | Add Chords menu: the header row (Add Chords, Jam/Type, Close) is dark cocoa in both Jam and Type; the Browse Popular Progressions bar uses the normal sheet colour. The "Add <chord>" button now sits to the right of the rolodex instead of on its own row (Root/Type/Ext widths rebalanced so Major / minor fit on a 375px phone). |
| 2026-12-16 | Rolodex wheels (Add Chords and Edit Chord) have a clear glass lens over the middle row so the selected value is obvious. |
| 2026-12-16 | Overlays follow the visible area on iOS: with the keyboard open (or Safari panned to a focused field) the Song settings page and the shared Dialog are sized and positioned from `visualViewport`, so their header / Done / Close cannot slide above the top of the screen. The shared Dialog also scrolls when taller than the visible area. Not testable in Playwright (no on-screen keyboard), so it is covered by a unit test of the hook; needs a check on a real iPhone. |
| 2026-12-16 | Alert (confirm) dialogs follow the visible area like the other dialogs. In the Chords view the Spice button sits at the right edge of the focused block row. The orange "Add <chord>" button in Add Chords carries an arrow. |
| 2026-12-17 | Adding a chord from Add Chords no longer brings the retracted nav back. The editor kept the target row 96px below the top of the screen (assuming a visible nav) and re-ran that after every sheet resize, scrolling up and re-showing the nav; it now only scrolls up for a new target and only as far as the header that is actually showing. |
| 2026-12-17 | Writing lyrics on small screens: tapping or focusing a lyric line scrolls it clear of the Record / Edit / Add bar and the keyboard (it follows the bar, which already docks above the keyboard), and tapping a lyric line retracts the nav. The nav is left alone when Write opens (the first line is focused automatically) and stays hidden through the keyboard-opening scroll; the first real upward scroll after that brings it back. |
