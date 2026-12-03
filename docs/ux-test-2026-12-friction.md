# UX Test — Friction for Lyrics & Chords (December 2026)

**Question:** can a songwriter (1) jot lyrics, (2) revise them, (3) add chords, and
(4) change or try out progressions with **as few taps as possible**, **clear
signifiers** and **no ambiguity**?

**Method:** I walked through each task as a user would (a cognitive walkthrough),
using scripted Playwright sessions against the dev server on an iPhone 13 viewport
(390×844, touch). Every tap was counted. Typing on the keyboard counts as 0 taps,
and Enter counts as 1. I also scored each screen against Nielsen's heuristics,
focusing on signifiers, consistency, and match with the user's language. The
screenshots are in `docs/ux-test-2026-12/`.

Limits: desktop Chromium emulates the phone, so the real iOS soft keyboard isn't
covered (see 1.3). Audio was heard by its effect only.

---

## Scorecard

| # | Task | Taps (best path) | Verdict |
|---|---|---|---|
| 1 | Start a song and write 4 lines | **1** tap + 3 Enter | ✅ Excellent, except on first run (tutorial gets in the way) |
| 1b | Add a Chorus and keep typing | **2** | ✅ Good |
| 2 | Revise: split, merge, insert, paste, undo | **1** per action, like a text editor | ✅ Good. Moving lines is missing |
| 3 | Add C Am F G over a line (Type) | **2** taps + 4 × (type + Enter) | 🟡 Fast, but where chords land is unclear |
| 3b | Same with the JAM keypad | **7** | 🟡 Fun, but the screen is busy and the labels are unclear |
| 4 | Change Am → Em | **3** (tap chip → Edit → type + Enter) | ✅ Clear |
| 4b | Hear alternatives / try a substitution | Spice: **3+**, only in Arrange | 🔴 Hard to find from where you write |
| 4c | Try the song in another key | **4** (+ Save Settings) | 🟡 Works, but undo is broken (see 4.2) |

---

## Task 1 — Capture lyrics

**What works**
- Landing → **Write** puts the caret in the first lyric line in one tap.
  Enter starts a new line. This is about as low-friction as capture gets.
  (`t1-02-typed.png`)
- **+ Add Lyrics Section** → **Chorus** puts the caret straight into the new
  section's first line.

**Friction found**
1.1 **High — The first-run tutorial competes with writing.** (`t1-01-after-write.png`)
   - Coach mark *1/13* says "Write lyrics or build progressions? **Tap a tab to
     begin**", but the caret is already in a lyric line. That contradicts what
     the user sees, and 13 steps is a lot to sit through before writing.
   - The coach mark covers the **Song Title** field.
   - The floating **Skip Tutorial** pill sits on top of the lyric line being
     typed (`t1-02-typed.png`: "…ngs we used to know").
   - Tapping Skip Tutorial **drops the caret** (focus goes to `<body>`). The next
     keystrokes act as shortcuts: typing a space fired **Play**, which showed a
     "Nothing to play yet" toast, and the lyric was lost. That costs a tap and
     breaks the flow.

   *Fix:* skip the tour when the user arrived through "Write" and is typing.
   Show one short hint the first time they pause instead. Put focus back in the
   lyric line after Skip. Ignore global shortcuts unless the target is `body`
   *and* no lyric field was focused within the last second.

1.2 **Low — The section header looks disabled.** The grey filled card plus the
   grey Chords/Notes pills look inactive next to the cream paper. Only the
   lyric lines look "live".

1.3 **To verify on a device:** on iOS, focus set from code only opens the
   keyboard inside the tap's own event handler. The editor is revealed after a
   re-render, so check on a real iPhone that the keyboard appears without a
   second tap.

1.4 **Cosmetic:** on the landing page at 390 px, the tagline wraps and leaves a
   stray "." on its own line (`01-landing.png`).

## Task 2 — Revise lyrics

**What works:** the lyric list behaves like one text document:
- Enter in the middle of a line splits it.
- Backspace at the start of a line merges it with the line above.
- Pasting several lines spreads them over new lines.
- Undo reverts the last change in one tap.
- Section ⋮ menu offers Move Up/Down and Duplicate.

**Friction found**
2.1 **Medium — You can't move a line.** You can't drag a line within a section
   or move it to another section, so you have to cut and paste the text, and
   that loses the line's chords. This is the most common edit when revising a
   song.
2.2 **Low — The "ab" rhyme button isn't a clear signifier.** It's an
   underlined "ab" glyph with no label, so its meaning isn't obvious. A label
   such as "Rhymes" or a rhyme icon with a tooltip would fix it.
2.3 **Low — Up/Down arrows don't move between lines** (keyboard users only).
2.4 **Low — Pasting leaves an empty line at the end.**

## Task 3 — Add chords

Path: **Chords** toggle on the section (1) → tap a slot (1) → type `C` ⏎ `Am` ⏎
`F` ⏎ `G` ⏎. Typing auto-advances the slot and numbers work too (`4` → F).
That makes Type mode fast. (`t3-02-picker.png`, `t3-05-numerals.png`)

**Friction found**
3.1 **High — Chords aren't tied to words.** Chords land on a fixed grid of
   evenly spaced slots (0, 2, 4, 6…), not on syllables. In
   `t3-05-numerals.png` nothing tells you whether "Am" belongs to "rings" or
   "on". This is the main ambiguity in the app, because lyricists think "the
   chord changes on *this word*."
   *Fix:* in Type mode, let the user tap a word (or put the caret in the lyric)
   to set the chord's position. Draw a faint tick from each chip down to the
   letter it falls on.

3.2 **High — The chord row is hidden for every section.** Each section has its
   own **Chords** toggle, and new sections start hidden. The only empty-state
   signifier ("add your chords here") appears *after* you turn it on.
   *Fix:* show the chord row by default once the song has any chord. Or put a
   faint "+ chord" target above every lyric line, which removes the toggle tap.

3.3 **High — Chord chips are too small to tap: 19×28 px** (Apple/WCAG want
   ≥44×44 / 24×24). Users will miss-tap the neighbouring slot, which opens the
   picker for a new chord. Make the hit area bigger with padding; the chip
   itself can stay small.

3.4 **Medium — The picker labels are inconsistent and unclear.**
   - The same sheet is titled **"VERSE 1 BLOCK 1"** in Type mode and
     **"VERSE 1 LINE 1"** in JAM mode. "Block" is the app's own word for a
     chord pattern; users think in lines.
   - The **"– 3 +"** stepper next to the input has no label (it's the octave).
     The **"/–"** dropdown is the slash bass, also unlabeled.
   - Chip colours (yellow vs blue) carry meaning that isn't explained.
   - Exit is **Done** in Type mode but **✕** in JAM mode, so it's unclear
     whether ✕ discards your chords. (It actually asks.)

3.5 **Medium — JAM mode** (`t4-01-jam.png`)
   - The display says **"0 CHORDS"** even when the line already has chords. It
     doesn't show the line's existing chords, so users can't tell whether
     Add appends or replaces.
   - There are two "Add" buttons (the **ADD** function key and the **# Add**
     keypad key), plus PLAY/STOP/CLEAR, Key change, and Oct. That's a lot of
     controls for "pick 4 chords."
   - Help text such as "8 ♭/♯ · 9 EXT · 0 TYPE" uses calculator shorthand.
   - **Add** closes the sheet, so doing the next line means starting over.
   *Fix:* show the target line's current chords in the display. Keep one Add
   button. After Add, move on to the next line instead of closing.

## Task 4 — Change and test progressions

**What works:** tapping a placed chip shows a clearly labeled
**Edit · Move · Select · Delete** bar (`t5-01-am-selected.png`). Edit pre-fills
"Am" and selects it, so Am → Em takes 3 taps. ▶ on each section plays just
that section.

**Friction found**
4.1 **High — Edit suggestions don't help you test alternatives.** Editing **Am**
   in C major suggests *Amaj7, Amaj9, Amaj9#11…* (`t5-02-edit.png`). Those
   chords have the wrong quality, and the list leaves out what a writer
   actually tries in that spot: the in-key neighbours (Em, F, C/E, Dm) and
   common substitutions. Each suggestion card also has two actions: "Preview"
   (the card) and "+". In Edit mode, it's unclear whether "+" replaces the
   chord or adds another.
   *Fix:* when editing, lead with "Try instead:" listing the in-key
   substitutes, colour-variant versions of the same chord (Am7, Am9), and
   borrowed chords. Tapping one should preview it *in context* (play the
   previous chord → candidate → next chord). Label the action **Replace**.

4.2 **High (bug) — Undo after transpose undoes two steps.** Reproduced 2/2:
   enter C Am F G, transpose +2 (D Bm G A), then tap Undo → **C Am F**. The
   G disappeared along with the transpose. A second Undo leaves C Am. Redo
   restores it, but users will think a chord was deleted. The last chord added
   and the transpose seem to be merged into one undo step.

4.3 **Medium — "Spice" (the vibe-based reharmonizer) is hidden from where
   chords are written.** It's only in **Arrange**, behind an unlabeled ✨
   icon on each pattern block. It isn't offered in the Write chord picker or
   the chip action bar. Once open, it's clear (`t7-01-spice.png`), though it
   has the same ✕ vs **Done 💪** ambiguity.
   *Fix:* add **Spice** (or "Try variations") to the chip action bar and to
   the section ⋮ menu in Write.

4.4 **Medium — Key/Transpose wording and confirmation** (`t6-02-attrs.png`)
   - **KEY** and **TRANSPOSE** sit side by side. It isn't clear that changing
     KEY only relabels the key, while TRANSPOSE moves every chord.
   - Changes need an explicit **Save Settings** tap, while the rest of the
     app saves instantly.
   *Fix:* apply changes live, and add a hint such as "Moves all chords".

4.5 **Low — Arrange mode leftovers**
   - The info banner says "…matching section in the **Lyrics tab**". That tab
     is now called "Write and Record".
   - The sticky Record/Add Lyrics Section bar covers the block's chord cells.
   - "Add **Lyrics** Section" is the main action in Arrange too.

---

## Top 6 fixes, by friction removed per effort

1. **Chord-to-word anchoring** (3.1): removes the biggest ambiguity.
2. **Chord row visible by default + 44 px chip hit areas** (3.2, 3.3): saves
   one tap per section and prevents mis-taps.
3. **"Try instead" substitutions in Edit, previewed in context** (4.1) **+ Spice
   reachable from Write** (4.3): turns "testing progressions" into one tap per
   idea.
4. **Fix undo merging chord-add with transpose** (4.2): a correctness bug.
5. **Tutorial doesn't hijack first capture; focus returns after Skip** (1.1).
6. **Consistent picker language**: Line not Block, labeled Octave/Bass, one
   Add, Done everywhere (3.4, 3.5).
