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

- ⬜ **B1 Section look.** Remove the saturated grey/tinted header. One light tint
  fill for the whole section (header + lines), from the section colour; default
  is a very light paper shade. Replace the ♪ icon with a **drag handle** that
  reorders the section.
- ⬜ **B2 Add after the focused section.** The Add action inserts the new section
  after the section that holds the caret, or at the end if none. The active section
  gets a subtle **blue** highlight so the landing spot is visible. No implicit
  splitting of a section.
- ⬜ **B3 `/` menu (keyboard).** On an empty line, `/` opens a menu at the caret:
  ↑/↓ to move, Enter to commit, or type to filter ("chorus"); an unmatched name
  becomes a custom section. Keyboard only; mobile uses the toolbar.
- ⬜ **B4 Rename "Add Lyrics Section" → "Add".** It expands into a toolbar with the
  section types, and leaves room for other things later.
- ⬜ **B5 Floating toolbar: one Add + one Edit.** Edit shows what it targets by a
  **blue highlight** on the section / selected lines / chord, not by text. Move the section ⋮ menu items
  (move, change type, duplicate, colour, key change, sound, delete) into the Edit
  side of the toolbar. Trial it and compare with the menu. Toolbar buttons must not
  steal focus from the lyric field. (Report 3.4, 3.5)
- ⬜ **B6 Explicit "Split section here"** as its own item, never implied by Add.

## C. Multi-line selection and moving lines (decided, details in discussion)

- ⬜ **C1 Row selection (Notion-style block selection).** Inside a line, normal text
  selection. Esc or dragging past the edge selects whole lines; Shift+↑/↓ extends;
  on mobile long-press then tap more. Lines and chord rows are selected as pairs
  (line A, chord A, line B, chord B).
- ⬜ **C2 Typed clipboard.** Cut, copy and paste lyrics only, chords only, or both,
  so chords can be separated from their lines and the reverse. Pasting **both**
  inserts new lines after the target line.
- ⬜ **C3 Move lines flow.** Section menu → select lines with checkboxes → "Move" →
  scroll to the destination → tap a row's drop zone → the lines land after it.
  Needs a "top of section" drop target. (Report 2.1)

## D. From the report, not yet discussed

- 💬 **D1 Chords aren't tied to words** (chords sit on a fixed grid). Biggest
  ambiguity in the app. (Report 3.1)
- ⬜ **D2 Chord chips are 19×28 px.** Enlarge the hit area to ≥44 px. (Report 3.3)
- ⬜ **D3 Chord picker labels.** "Line" not "Block". Label Octave and Bass. One Add
  button in JAM. Show the line's existing chords in JAM. Same exit button (Done)
  in both modes. Go to the next line after Add. (Report 3.4, 3.5)
- ⬜ **D4 Spice reachable from Write** (chip action bar and section menu), not only
  from Arrange. (Report 4.3)
- ⬜ **D5 Key vs Transpose wording.** Apply live, no "Save Settings", hint "Moves all
  chords". (Report 4.4)
- ⬜ **D6 Arrange leftovers.** "Lyrics tab" wording in the banner. The sticky bar
  covers the chord cells. (Report 4.5)
- ⬜ **D7 Small ones.** Label the "ab" rhyme button (2.2). Landing tagline wraps to a
  stray "." at 390 px. Paste leaves a trailing empty line (2.4). ↑/↓ between lines
  (2.3).
- ⬜ **D8 Coach marks** cover the Song Title field when the tutorial is on (1.1).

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
| 2026-12-03 | Chord row visible by default; tutorial opt-in; new song starts with "Start writing…" |
