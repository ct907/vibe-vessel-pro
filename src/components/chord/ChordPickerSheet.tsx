import { useEffect, useMemo, useRef, useState } from "react";
import type { RefObject } from "react";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { ChordSymbol, suggestChords, nashvilleLadder, parseChord, normalizeRoot, parseNashvilleInput, transposeChord, rootToPc } from "@/lib/music/chords";
import { effectiveKeyAt } from "@/lib/music/keyChange";
import { useSongStore } from "@/store/song";
import { getChordColorClasses } from "@/lib/music/chordColor";
import { playChord } from "@/lib/music/audio";
import { ChevronRight, Play } from "lucide-react";
import { useIsMobile } from "@/hooks/use-mobile";
import { useSidePanel, useDockedPanelWidth, SIDE_PANEL_CLASS } from "@/hooks/use-side-panel";
import { cn } from "@/lib/utils";
import { PresetList } from "@/components/progressions/PresetList";
import { ChordInputTabs } from "@/components/chord/ChordInputTabs";

const OCTAVE_OPTIONS = [3, 4, 5];
const BASS_NOTES = ["C", "C#", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"] as const;

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialChord?: ChordSymbol;
  onPick: (chord: ChordSymbol) => void;
  /**
   * Optional batch insertion callback for Nashville sequences. When provided,
   * the picker hands the parsed chord list off in forward order and the parent
   * decides how to lay them out — used by ProgressionsTab to step `atBeat`
   * per chord so successive inserts don't collapse onto the same position.
   * When omitted, falls back to per-chord onPick calls (reversed so the
   * lyrics-row reflow logic resolves to correct SSOT order).
   */
  onPickBatch?: (chords: ChordSymbol[]) => void;
  /**
   * Section id whose effective key (per running key-change inheritance) governs
   * Nashville-number resolution. Falls back to the song's root key if omitted.
   */
  sectionId?: string;
  /** Active chord row's line id — used so ArrowUp/Down can refocus it. */
  activeLineId?: string;
  /** Active slot index — changes trigger input refocus to keep typing fast. */
  activeSlotIndex?: number;
  /** Optional controlled query (kept in sync with the active chord row). */
  query?: string;
  onQueryChange?: (q: string) => void;
  /** Live-save hook for octave-only edits (no chord re-pick). */
  onOctaveChange?: (octave: number) => void;
  /** Ref attached to the topmost input-row container — used by parent to anchor coach marks. */
  headerRef?: RefObject<HTMLDivElement | null>;
  /** The row/block being edited; it's scrolled clear of the sheet when it opens. */
  targetSelector?: string;
  /** Where the chords are going, e.g. "Verse 1 line 2". */
  contextLabel?: string;
  /** Alt+←/→ in the input nudges the chord being edited. */
  onNudge?: (dir: -1 | 1) => void;
}

export function ChordPickerSheet({ open, onOpenChange, initialChord, onPick, onPickBatch, sectionId, activeLineId, activeSlotIndex, query: queryProp, onQueryChange, onOctaveChange, headerRef, targetSelector, contextLabel, onNudge }: Props) {
  const [queryInner, setQueryInner] = useState("");
  const query = queryProp ?? queryInner;
  const setQuery = (q: string) => { setQueryInner(q); onQueryChange?.(q); };
  const [keyboardOffset, setKeyboardOffset] = useState(0);
  const [vvHeight, setVvHeight] = useState<number>(typeof window !== "undefined" ? window.innerHeight : 800);
  const [octave, setOctave] = useState<number>(3);
  const [browse, setBrowse] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const isMobile = useIsMobile();
  // Wide screens dock the picker beside the song; narrower ones keep the bottom sheet.
  const panelW = useDockedPanelWidth();
  const side = panelW > 0;
  useSidePanel(open && side, panelW);

  useEffect(() => {
    if (open) {
      setBrowse(false);
      if (queryProp === undefined) setQueryInner(initialChord ? toSounding(initialChord).display : "");
      setOctave(initialChord?.octave ?? 3);
      setTimeout(() => inputRef.current?.focus(), 50);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialChord, queryProp]);

  // When the user taps another slot in the chord row while the picker is
  // already open, the active line/anchor changes — refocus the input so the
  // user can keep typing without manually tapping back into the field.
  useEffect(() => {
    if (!open) return;
    setTimeout(() => inputRef.current?.focus(), 30);
  }, [open, activeLineId, activeSlotIndex, initialChord?.display]);

  useEffect(() => {
    if (!open || typeof window === "undefined") return;
    const vv = window.visualViewport;
    const update = () => {
      if (vv) {
        const overlap = window.innerHeight - (vv.height + vv.offsetTop);
        setKeyboardOffset(overlap > 0 ? overlap : 0);
        setVvHeight(vv.height);
      } else {
        setVvHeight(window.innerHeight);
      }
    };
    update();
    if (vv) {
      vv.addEventListener("resize", update);
      vv.addEventListener("scroll", update);
    }
    window.addEventListener("resize", update);
    return () => {
      if (vv) {
        vv.removeEventListener("resize", update);
        vv.removeEventListener("scroll", update);
      }
      window.removeEventListener("resize", update);
      setKeyboardOffset(0);
    };
  }, [open]);

  // With modal={false}, Radix won't auto-close on overlay click. Re-add that
  // behavior by attaching a click handler to the overlay element.
  useEffect(() => {
    if (!open) return;
    const id = window.setTimeout(() => {
      const overlay = document.querySelector<HTMLElement>("[data-radix-dialog-overlay]");
      if (!overlay) return;
      overlay.style.pointerEvents = "auto";
      const onClick = () => onOpenChange(false);
      overlay.addEventListener("click", onClick);
      (overlay as any).__chordPickerCleanup = () => overlay.removeEventListener("click", onClick);
    }, 0);
    return () => {
      window.clearTimeout(id);
      const overlay = document.querySelector<HTMLElement>("[data-radix-dialog-overlay]");
      const cleanup = overlay && (overlay as any).__chordPickerCleanup;
      if (cleanup) cleanup();
    };
  }, [open, onOpenChange]);

  const meta = useSongStore((s) => s.meta);
  const sections = useSongStore((s) => s.sections);
  const effective = useMemo(
    () => (sectionId ? effectiveKeyAt(sections, sectionId, meta) : { root: meta.keyRoot, mode: meta.keyMode, offset: 0 }),
    [sections, sectionId, meta],
  );
  const sectionOffset = effective.offset;
  const toSounding = (c: ChordSymbol): ChordSymbol =>
    sectionOffset ? { ...transposeChord(c, sectionOffset), octave: c.octave } : c;
  const toStorage = (c: ChordSymbol): ChordSymbol =>
    sectionOffset ? { ...transposeChord(c, -sectionOffset), octave: c.octave } : c;
  const exact = useMemo(() => parseChord(query.trim()), [query]);
  const nashvilleChords = useMemo(
    () => parseNashvilleInput(query.trim(), effective.root, effective.mode),
    [query, effective.root, effective.mode],
  );
  // A single Nashville number resolves to one chord — surface that chord's root
  // variations in the grid (just like typing the root letter) so the user can
  // pick any quality below the input. Multi-number sequences keep their grouped
  // preview band instead.
  const originalDisplay = initialChord ? toSounding(initialChord).display : null;
  const showInKey = !!initialChord && (!query.trim() || query.trim() === originalDisplay);
  const suggestions = useMemo(
    () =>
      showInKey
        ? nashvilleLadder(effective.root, effective.mode)
            .filter((d) => d.chord.display !== originalDisplay)
            .map((d) => ({ symbol: d.chord, label: d.numeral }))
        : nashvilleChords && nashvilleChords.length === 1
          ? suggestChords(nashvilleChords[0].root)
          : suggestChords(query),
    [query, nashvilleChords, showInKey, effective.root, effective.mode, originalDisplay],
  );

  // Picking a chord no longer auto-closes the sheet — user can keep adding chords.
  // Close manually via the X button. Pressing Enter or double-tapping a suggestion
  // simply commits the chord and clears the input for the next entry.
  const handlePick = (chord: ChordSymbol) => {
    onPick({ ...toStorage(chord), octave });
    setQuery("");
    setTimeout(() => inputRef.current?.focus(), 30);
  };

  const handlePickNashville = (chords: ChordSymbol[]) => {
    const stamped = chords.map((c) => ({ ...toStorage(c), octave }));
    if (onPickBatch) {
      onPickBatch(stamped);
    } else {
      stamped.forEach((c) => onPick(c));
    }
    setQuery("");
    setTimeout(() => inputRef.current?.focus(), 30);
  };

  const handlePresetUse = (chords: ChordSymbol[]) => {
    if (chords.length === 0) return;
    const stamped = chords.map((c) => ({ ...toStorage(c), octave }));
    if (onPickBatch) {
      onPickBatch(stamped);
    } else {
      stamped.forEach((c) => onPick(c));
    }
    // Adding a preset progression keeps the picker open (like single-chord and
    // typed-Nashville adds) so the user can keep building. PresetList only
    // shows in add mode, so we never need to close here.
    setBrowse(false);
    setQuery("");
    setTimeout(() => inputRef.current?.focus(), 30);
  };

  // Same contract as FocusedChordEditor: publish how much of the page the sheet
  // covers (the editor pads its bottom by it) and scroll the row or block being
  // edited clear of the sheet, so the writer can see what they're changing.
  // State, not a ref: the sheet's portal mounts a render after `open` flips.
  const [contentEl, setContentEl] = useState<HTMLDivElement | null>(null);
  useEffect(() => {
    const root = document.documentElement;
    const el = contentEl;
    if (!open || !el) return;
    // Docked, only the keyboard covers the page.
    const apply = () => root.style.setProperty("--chord-sheet-h", `${(side ? 0 : el.offsetHeight) + keyboardOffset}px`);
    apply();
    const ro = new ResizeObserver(apply);
    ro.observe(el);
    return () => {
      ro.disconnect();
      root.style.removeProperty("--chord-sheet-h");
    };
  }, [open, contentEl, side, keyboardOffset]);
  useEffect(() => {
    if (!open || !targetSelector || !contentEl) return;
    // Let the page take the sheet-height padding first so there's room to scroll.
    const id = window.setTimeout(() => {
      const el = document.querySelector<HTMLElement>(targetSelector);
      if (!el) return;
      const rect = el.getBoundingClientRect();
      // The keyboard covers the bottom of the layout viewport on iOS, and a
      // short (landscape) viewport has no room for the 96px header allowance.
      const limit = window.innerHeight - keyboardOffset - (side ? 0 : contentEl.offsetHeight) - 12;
      const topMargin = vvHeight < 560 ? 12 : 96;
      if (rect.bottom > limit) window.scrollBy({ top: rect.bottom - limit, behavior: "smooth" });
      else if (rect.top < topMargin) window.scrollBy({ top: rect.top - topMargin, behavior: "smooth" });
    }, 60);
    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, targetSelector, contentEl, side, keyboardOffset]);

  // Reserve ~140px from top so the highlighted chord row (positioned ~80px from top) stays visible.
  const TOP_RESERVED = 140;
  const SHEET_CHROME = isMobile ? 160 : 200;
  // Desktop: cap the sheet at 40% of viewport height so a short query like
  // "G" doesn't flood the screen with a long scrolling list. Mobile keeps
  // the previous behavior (use as much height as is available above the
  // editing row) because there's much less screen real estate to work with
  // and the keyboard already eats most of it.
  const sheetMaxHeight = browse
    ? Math.max(220, vvHeight - 24)
    : isMobile
    ? Math.max(220, vvHeight - TOP_RESERVED)
    : Math.max(220, Math.min(vvHeight * 0.4, vvHeight - TOP_RESERVED));
  const gridMaxHeight = Math.max(80, sheetMaxHeight - SHEET_CHROME);

  return (
    <Sheet open={open} onOpenChange={onOpenChange} modal={false}>
      <SheetContent
        ref={setContentEl}
        side={side ? "right" : "bottom"}
        hideClose
        onEscapeKeyDown={(e) => {
          if (!browse) return;
          e.preventDefault();
          setBrowse(false);
          setTimeout(() => inputRef.current?.focus(), 30);
        }}
        className={cn("overflow-hidden flex flex-col pt-10", side ? cn(SIDE_PANEL_CLASS, "p-4 pt-12") : "rounded-t-2xl transition-[bottom] duration-150")}
        style={side ? { background: "var(--ink-soft)", width: panelW, top: 0, bottom: keyboardOffset, height: "auto" } : { bottom: `${keyboardOffset}px`, maxHeight: `${sheetMaxHeight}px`, background: "var(--ink-soft)" }}
        onOpenAutoFocus={(e) => {
          // We focus the input ourselves; don't let Radix steal focus from
          // the chord row if user tapped to switch back.
          e.preventDefault();
          setTimeout(() => inputRef.current?.focus(), 30);
        }}
        onCloseAutoFocus={(e) => e.preventDefault()}
        onPointerDownOutside={(e) => {
          // Allow taps on the underlying chord row / chord chips to focus them
          // without closing the sheet — but tapping a LYRIC input should close
          // the picker so the user can edit the lyric line normally.
          const t = e.target as HTMLElement | null;
          if (t && t.closest("[data-chord-row]")) {
            e.preventDefault();
          }
        }}
        onInteractOutside={(e) => {
          const t = e.target as HTMLElement | null;
          if (t && t.closest("[data-chord-row]")) {
            e.preventDefault();
          }
        }}
      >
        <div className={cn("absolute left-4 right-3 flex items-center gap-3", side ? "top-3" : "top-1.5")}>
          <SheetTitle asChild>
            <div className="text-sm font-display font-semibold shrink-0" style={{ color: "var(--paper-card)" }}>
              {browse ? "Browse Popular Progressions" : initialChord ? "Edit Chord" : "Add Chords"}
            </div>
          </SheetTitle>
          {contextLabel && (
            <span className="min-w-0 truncate text-[11px] font-semibold uppercase tracking-wide" style={{ color: "var(--paper-card)", opacity: 0.7 }}>
              {contextLabel}
            </span>
          )}
          {!initialChord && !browse && <ChordInputTabs />}
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            className="btn-sculpt-amber ml-auto inline-flex h-7 shrink-0 items-center justify-center rounded-lg px-4 text-sm font-semibold"
          >
            Done
          </button>
        </div>
        {browse ? (
        <div className="flex-1 min-h-0 flex flex-col gap-3">
          <div ref={headerRef} className="shrink-0">
            <button
              type="button"
              onClick={() => {
                setBrowse(false);
                setTimeout(() => inputRef.current?.focus(), 30);
              }}
              className="btn-sculpt-cocoa inline-flex items-center gap-1 rounded-lg h-8 px-3 text-sm font-semibold"
            >
              Type In Chords
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
          <div className="flex-1 min-h-0 overflow-y-auto">
            <PresetList heading="" onUse={handlePresetUse} />
          </div>
        </div>
        ) : (
        <div className="space-y-3 flex-1 min-h-0 flex flex-col overflow-y-auto">
          <div ref={headerRef} className={cn("flex items-stretch gap-1.5 shrink-0", side && "flex-wrap")}>

            <input
              ref={inputRef}
              data-chord-picker-input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Type a chord… e.g. Bbm9, Fmaj7, Csus4"
              style={{
                flex: side ? "1 1 100%" : 1,
                minWidth: 0,
                background: "var(--paper-card)",
                boxShadow: "var(--shadow-sculpt-cream-rest)",
                border: 0,
                borderRadius: 8,
                padding: "10px 14px",
                fontFamily: "'JetBrains Mono', monospace",
                fontWeight: 600,
                fontSize: 15,
                color: "var(--ink)",
                outline: "none",
              }}
              onFocus={(e) => { e.currentTarget.style.boxShadow = "var(--shadow-sculpt-cream-press)"; }}
              onBlur={(e) => { e.currentTarget.style.boxShadow = "var(--shadow-sculpt-cream-rest)"; }}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  if (nashvilleChords) { handlePickNashville(nashvilleChords); return; }
                  if (exact) { handlePick(exact); return; }
                }
                if (e.altKey && (e.key === "ArrowLeft" || e.key === "ArrowRight")) {
                  e.preventDefault();
                  onNudge?.(e.key === "ArrowLeft" ? -1 : 1);
                  return;
                }
                if ((e.key === "ArrowUp" || e.key === "ArrowDown") && activeLineId) {
                  e.preventDefault();
                  const el = document.querySelector<HTMLDivElement>(`[data-chord-row="${activeLineId}"]`);
                  el?.focus();
                }
              }}
            />
            <ChordTypeHelpers query={query} onChange={setQuery} />
            <SlashBassPicker query={query} onChange={setQuery} />
            <Select value={String(octave)} onValueChange={(v) => { const o = Number(v); setOctave(o); onOctaveChange?.(o); }}>
              <SelectTrigger
                className="h-10 w-[64px] px-2 text-xs font-mono-chord border-0"
                style={{ background: "var(--paper-card)", boxShadow: "var(--shadow-sculpt-cream-rest)", borderRadius: 8 }}
                aria-label="Audition octave"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {OCTAVE_OPTIONS.map((o) => (
                  <SelectItem key={o} value={String(o)} className="text-xs font-mono-chord">
                    Oct {o}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {nashvilleChords && nashvilleChords.length > 1 && (
            <button
              type="button"
              onClick={() => handlePickNashville(nashvilleChords)}
              className="flex items-center flex-wrap gap-1.5 px-3 py-2 rounded-lg w-full text-left transition-all bg-[var(--paper-shade)] hover:bg-[var(--paper-card)] hover:ring-2 hover:ring-[var(--primary)]"
              aria-label={`Add ${nashvilleChords.length} Nashville chords`}
            >
              <span className="text-[10px] uppercase tracking-wide text-muted-foreground">Nashville</span>
              {nashvilleChords.map((c, i) => (
                <span
                  key={i}
                  className="font-mono-chord font-semibold px-2 py-0.5 rounded-md text-sm noise-texture-chip"
                  style={getChordColorClasses(c).style}
                >
                  {c.display}
                </span>
              ))}
              <span className="text-[10px] text-muted-foreground ml-auto">↩ Add {nashvilleChords.length}</span>
            </button>
          )}

          {!query.trim() && !showInKey && (
            <p className="text-sm text-muted-foreground">
              Type a root letter (A–G) for variations, or a full chord like <code className="font-mono-chord">Fmaj7</code>. Or type Nashville numbers like <code className="font-mono-chord">2 5 1</code>, with a suffix like <code className="font-mono-chord">2m7</code> or <code className="font-mono-chord">5M9</code>.
            </p>
          )}

          {showInKey && (
            <p className="text-xs uppercase tracking-wide text-muted-foreground -mb-1">Swap for another chord in your key</p>
          )}

          {(query.trim() || showInKey) && (
            isMobile ? (
              <div className="overflow-x-auto overflow-y-hidden -mx-1 px-1 shrink-0">
                <div className="flex gap-2 w-max pb-2">
                  {suggestions.map((s) => {
                    const colors = getChordColorClasses(s.symbol);
                    return (
                      <div
                        key={s.symbol.display}
                        style={colors.style}
                        className={cn(
                          colors.className,
                          "noise-texture-chip group relative rounded-md border-none min-w-[110px]",
                        )}
                      >
                        <button
                          type="button"
                          onClick={() => handlePick(s.symbol)}
                          className="flex flex-col items-start gap-0.5 w-full px-3 py-2 pr-8 text-left bg-transparent border-0"
                        >
                          <span className="font-mono-chord font-semibold">{s.symbol.display}</span>
                          <span className="text-[10px] opacity-80 truncate w-full">{s.label}</span>
                        </button>
                        <button
                          type="button"
                          aria-label={`Preview ${s.symbol.display}`}
                          onClick={() => void playChord(s.symbol, undefined, octave)}
                          className="absolute top-2 right-2 rounded-full p-1 bg-black/10 hover:bg-black/20"
                        >
                          <Play className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="-mx-1 px-1 shrink-0">
                <div className={cn("grid grid-cols-2 gap-2", !side && "sm:grid-cols-3")}>
                  {suggestions.map((s) => {
                    const colors = getChordColorClasses(s.symbol);
                    return (
                      <div
                        key={s.symbol.display}
                        style={colors.style}
                        className={cn(
                          colors.className,
                          "noise-texture-chip group flex items-center justify-between gap-2 rounded-md border-none text-left",
                        )}
                      >
                        <button
                          type="button"
                          onClick={() => handlePick(s.symbol)}
                          className="min-w-0 flex-1 px-3 py-2 text-left bg-transparent border-0"
                        >
                          <div className="font-mono-chord font-semibold">{s.symbol.display}</div>
                          <div className="text-xs opacity-80 truncate">{s.label}</div>
                        </button>
                        <button
                          type="button"
                          aria-label={`Preview ${s.symbol.display}`}
                          onClick={() => void playChord(s.symbol, undefined, octave)}
                          className="rounded-full p-1.5 mr-2 shrink-0 bg-black/10 hover:bg-black/20"
                        >
                          <Play className="h-4 w-4" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )
          )}

          {!initialChord && (
            <div className="shrink-0">
              <button
                type="button"
                onClick={() => setBrowse(true)}
                className="btn-sculpt-cocoa inline-flex items-center gap-1 rounded-lg h-8 px-3 text-sm font-semibold"
              >
                Browse Popular Progressions
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          )}

        </div>
        )}

      </SheetContent>
    </Sheet>
  );
}

// ============================================================================
// Slash-bass dropdown. Shows /—, /C, /D, /Eb … options; the option matching
// the current slash bass (detected from the typed query via pitch class) is
// pre-selected. Picking /— clears the bass.
// ============================================================================

export function SlashBassPicker({ query, onChange }: { query: string; onChange: (q: string) => void }) {
  const root = rootOf(query);
  const rl = rootLen(query);
  const tail = query.trim().slice(rl);
  const [core, currentBass] = splitSlash(tail);
  const currentPc = currentBass ? rootToPc(currentBass) : -1;
  const activeNote = currentPc >= 0 ? (BASS_NOTES.find((n) => rootToPc(n) === currentPc) ?? null) : null;

  const handleChange = (value: string) => {
    if (value === "__none") {
      onChange(root + core);
    } else {
      onChange(`${root}${core}/${value}`);
    }
  };

  return (
    <Select value={activeNote ?? "__none"} onValueChange={handleChange}>
      <SelectTrigger
        className="h-10 w-[88px] px-2 text-xs font-mono-chord border-0"
        style={{ background: "var(--paper-card)", boxShadow: "var(--shadow-sculpt-cream-rest)", borderRadius: 8 }}
        aria-label="Slash bass note"
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="__none" className="text-xs font-mono-chord">/—</SelectItem>
        {BASS_NOTES.map((note) => (
          <SelectItem key={note} value={note} className="text-xs font-mono-chord">/{note}</SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

// ============================================================================
// Helper dropdowns shown to the right of the chord input.
// They compose into the typed query string; the user can still type freely.
// Phase 1.5: Type × Variant (context-sensitive) + altered-dominant chips +
// slash-bass select. Covers the full vocabulary in COMMON_QUALITIES.
// ============================================================================

type TypeKey = "maj" | "m" | "dim" | "aug" | "sus" | "5";

const TYPE_OPTIONS: { value: TypeKey; label: string }[] = [
  { value: "maj", label: "maj" },
  { value: "m",   label: "m" },
  { value: "dim", label: "dim" },
  { value: "aug", label: "aug" },
  { value: "sus", label: "sus" },
  { value: "5",   label: "5" },
];

// Variant suffixes per Type. Empty string = base triad / no variant.
const VARIANTS_BY_TYPE: Record<TypeKey, { value: string; label: string }[]> = {
  maj: [
    { value: "",      label: "—" },
    { value: "6",     label: "6" },
    { value: "7",     label: "7" },
    { value: "9",     label: "9" },
    { value: "11",    label: "11" },
    { value: "13",    label: "13" },
    { value: "6/9",   label: "6/9" },
    { value: "add9",  label: "add9" },
    { value: "add11", label: "add11" },
  ],
  m: [
    { value: "",     label: "—" },
    { value: "6",    label: "6" },
    { value: "7",    label: "7" },
    { value: "9",    label: "9" },
    { value: "11",   label: "11" },
    { value: "13",   label: "13" },
    { value: "Maj7", label: "Maj7" },
  ],
  dim: [
    { value: "",     label: "—" },
    { value: "7",    label: "7" },
    { value: "m7b5", label: "ø" },
  ],
  aug: [
    { value: "",  label: "—" },
    { value: "7", label: "7" },
  ],
  sus: [
    { value: "2", label: "2" },
    { value: "4", label: "4" },
  ],
  "5": [{ value: "", label: "—" }],
};

const ALTERED_CHIPS: { value: "" | "alt" | "#5" | "b9" | "#9"; label: string }[] = [
  { value: "",    label: "plain" },
  { value: "alt", label: "alt" },
  { value: "#5",  label: "#5" },
  { value: "b9",  label: "b9" },
  { value: "#9",  label: "#9" },
];

function rootOf(query: string): string {
  return normalizeRoot(query.trim()) ?? "C";
}
function rootLen(query: string): number {
  const m = query.trim().match(/^[A-Ga-g][#b]?/);
  return m ? m[0].length : 0;
}
function splitSlash(tail: string): [string, string] {
  if (/^6\/9(?!\/)/.test(tail)) {
    const after = tail.slice(3);
    if (after.startsWith("/")) {
      const bass = normalizeRoot(after.slice(1)) ?? "";
      return ["6/9", bass];
    }
    return ["6/9", ""];
  }
  const i = tail.indexOf("/");
  if (i < 0) return [tail, ""];
  const bass = normalizeRoot(tail.slice(i + 1)) ?? "";
  return [tail.slice(0, i), bass];
}

function detectType(core: string): TypeKey {
  const c = core.toLowerCase();
  if (c.startsWith("sus")) return "sus";
  if (/^5(?!\d)/.test(c)) return "5";
  if (c.startsWith("maj")) return "maj";
  if (c.startsWith("m") && !c.startsWith("maj")) return "m";
  if (c.startsWith("dim") || c.startsWith("°")) return "dim";
  if (c.startsWith("aug") || c.startsWith("+")) return "aug";
  return "maj";
}

function detectVariant(core: string, type: TypeKey): string {
  const lc = core.toLowerCase();
  if (type === "maj") {
    if (lc === "") return "";
    if (lc.startsWith("maj13")) return "13";
    if (lc.startsWith("maj11")) return "11";
    if (lc.startsWith("maj9"))  return "9";
    if (lc.startsWith("maj7"))  return "7";
    if (lc.startsWith("6/9"))   return "6/9";
    if (lc.startsWith("add11")) return "add11";
    if (lc.startsWith("add9"))  return "add9";
    if (/^7(alt|#5|b9|#9)?/.test(lc)) return "7";
    if (lc.startsWith("13"))    return "13";
    if (lc.startsWith("11"))    return "11";
    if (lc.startsWith("9"))     return "9";
    if (lc.startsWith("6"))     return "6";
    return "";
  }
  if (type === "m") {
    const rest = lc.slice(1);
    if (rest.startsWith("maj7")) return "Maj7";
    if (rest.startsWith("13"))   return "13";
    if (rest.startsWith("11"))   return "11";
    if (rest.startsWith("9"))    return "9";
    if (rest.startsWith("7b5"))  return ""; // m7b5 detected at type=dim/m? we surface under dim
    if (rest.startsWith("7"))    return "7";
    if (rest.startsWith("6"))    return "6";
    return "";
  }
  if (type === "dim") {
    const rest = lc.replace(/^dim|^°/, "");
    if (rest.startsWith("7")) return "7";
    return "";
  }
  if (type === "aug") {
    const rest = lc.replace(/^aug|^\+/, "");
    if (rest.startsWith("7")) return "7";
    return "";
  }
  if (type === "sus") {
    return lc.includes("2") ? "2" : "4";
  }
  return "";
}

function detectAltered(core: string): "" | "alt" | "#5" | "b9" | "#9" {
  const m = core.match(/^7(alt|#5|b9|#9)/);
  return (m?.[1] as any) ?? "";
}

interface HelpersProps { query: string; onChange: (q: string) => void; }

function ChordTypeHelpers({ query, onChange }: HelpersProps) {
  const root = rootOf(query);
  const rl = rootLen(query);
  const tail = query.trim().slice(rl);
  const [core, bass] = splitSlash(tail);
  const typeVal = detectType(core);
  const variantVal = detectVariant(core, typeVal);
  const alteredVal = typeVal === "maj" && variantVal === "7" ? detectAltered(core) : "";

  const variants = VARIANTS_BY_TYPE[typeVal];

  const compose = (
    t: TypeKey,
    v: string,
    alt: "" | "alt" | "#5" | "b9" | "#9",
    b: string,
  ): string => {
    let suffix = "";
    if (t === "maj") {
      if (v === "")      suffix = "";
      else if (v === "6" || v === "6/9" || v === "add9" || v === "add11") suffix = v;
      else if (v === "7") suffix = "7" + alt;
      else                suffix = "maj" + v;
    } else if (t === "m") {
      if (v === "")          suffix = "m";
      else if (v === "Maj7") suffix = "mMaj7";
      else                   suffix = "m" + v;
    } else if (t === "dim") {
      if (v === "")          suffix = "dim";
      else if (v === "m7b5") suffix = "m7b5";
      else                   suffix = "dim" + v;
    } else if (t === "aug") {
      suffix = v === "7" ? "aug7" : "aug";
    } else if (t === "sus") {
      suffix = "sus" + (v || "4");
    } else if (t === "5") {
      suffix = "5";
    }
    const slash = b ? `/${b}` : "";
    return `${root}${suffix}${slash}`;
  };

  const handleType = (next: TypeKey) => {
    const firstVariant = VARIANTS_BY_TYPE[next][0]?.value ?? "";
    onChange(compose(next, firstVariant, "", bass));
  };

  return (
    <>
      <Select value={typeVal} onValueChange={(v) => handleType(v as TypeKey)}>
        <SelectTrigger
          className="h-10 w-[68px] px-2 text-xs font-mono-chord border-0"
          style={{ background: "var(--paper-card)", boxShadow: "var(--shadow-sculpt-cream-rest)", borderRadius: 8 }}
          aria-label="Chord type"
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {TYPE_OPTIONS.map((o) => (
            <SelectItem key={o.value} value={o.value} className="text-xs font-mono-chord">{o.label}</SelectItem>
          ))}
        </SelectContent>
      </Select>

      <Select
        value={variantVal || "__base"}
        onValueChange={(v) => onChange(compose(typeVal, v === "__base" ? "" : v, "", bass))}
      >
        <SelectTrigger
          className="h-10 w-[78px] px-2 text-xs font-mono-chord border-0"
          style={{ background: "var(--paper-card)", boxShadow: "var(--shadow-sculpt-cream-rest)", borderRadius: 8 }}
          aria-label="Chord variant"
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {variants.map((o) => (
            <SelectItem
              key={o.value || "__base"}
              value={o.value || "__base"}
              className="text-xs font-mono-chord"
            >
              {o.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      {typeVal === "maj" && variantVal === "7" && (
        <div className="flex items-center gap-1 ml-1" role="group" aria-label="Altered dominant">
          {ALTERED_CHIPS.map((c) => {
            const isActive = alteredVal === c.value;
            const isAltered = c.value !== "";
            const activeGrad = isAltered
              ? "linear-gradient(to right in oklch, oklch(0.9088 0.0353 150.52), oklch(0.8693 0.0443 18.04))"
              : "linear-gradient(to right in oklch, oklch(0.9013 0.0465 54.45), oklch(0.8744 0.0387 264.35))";
            return (
              <button
                key={c.value || "plain"}
                type="button"
                onClick={() => onChange(compose("maj", "7", c.value, bass))}
                style={{
                  background: isActive ? activeGrad : "var(--paper-shade)",
                  color: "oklch(0.25 0.02 260)",
                  border: isActive ? "2px solid oklch(0.75 0.05 80)" : "2px solid transparent",
                  borderRadius: 6,
                  padding: "0 8px",
                  height: 28,
                  fontSize: 10,
                  fontFamily: "'JetBrains Mono', monospace",
                  fontWeight: 600,
                  cursor: "pointer",
                  transition: "border-color 120ms ease, background 120ms ease",
                }}
              >
                {c.label}
              </button>
            );
          })}
        </div>
      )}
    </>
  );
}
