import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useUIStore } from "@/store/ui";
import { useIsDesktop } from "@/hooks/use-mobile";
import { useDockedPanelWidth, useSidePanel } from "@/hooks/use-side-panel";
import { cn } from "@/lib/utils";
import { ChordQualityRoller } from "./ChordQualityRoller";
import { nashvilleLadder, type ChordSymbol, type Mode as KeyMode } from "@/lib/music/chords";
import { getChordColorClasses } from "@/lib/music/chordColor";
import {
  Pencil,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ChevronDown,
  Minus,
  Plus,
  CheckSquare,
  ListChecks,
  Copy,
  ClipboardPaste,
  Scissors,
  Trash2,
  X,
  Sparkles,
} from "lucide-react";

type Mode = "progression" | "lyrics";

export interface FloatingChordToolbarProps {
  mode: Mode;
  /** When true, the Pencil FAB trigger button is hidden (sticky bar provides it). */
  hideTrigger?: boolean;
  /** On mobile, auto-expand the menu whenever a chord is active/selected.
   *  Progressions opts out: tapping a chord shows a pencil overlay that opens
   *  the menu explicitly instead. Defaults to true. */
  autoExpandOnContext?: boolean;
  activeChord:
    | { id: string; display: string; octave?: number; lengthBeats?: number }
    | null;
  selectedCount: number;
  selectedOctaves?: number[];
  canShiftLeft: boolean;
  canShiftRight: boolean;
  onShift: (direction: -1 | 1) => void;
  /** Lyrics mode only: move the current selection to the chord row above/below. */
  onMoveVertical?: (direction: -1 | 1) => void;
  canMoveUp?: boolean;
  canMoveDown?: boolean;
  onResize?: (deltaBeats: number) => void;
  onOctaveChange?: (oct: number) => void;
  onSelectAll: () => void;
  onClearAll: () => void;
  /** Entering multi-select seeds the selection with the active chord. */
  onEnterMultiSelect?: () => void;
  onDelete?: () => void;
  onCopy?: () => void;
  /** Cut: copy the active chord / selection to the clipboard, then delete it. */
  onCut?: () => void;
  /** True when there is an active chord / selection to copy or cut. */
  canCut?: boolean;
  /** True when there are chords in the clipboard ready to paste. */
  canPaste?: boolean;
  onPaste?: () => void;
  /** When true, the toolbar shows the "select the area to paste" hint instead
   *  of the normal controls — the user is mid-paste, picking a target slot. */
  pasteMode?: boolean;
  onCancelPaste?: () => void;
  /** Opens the chord picker on the active chord. */
  onEditChord?: () => void;
  /** Copies the active chord(s) into the next free slot. */
  onDuplicate?: () => void;
  /** Opens Spice for the active chord's line. */
  onSpice?: () => void;
  /** Root / Type / Ext row for the active chord; greyed out for a multi-chord selection. */
  quality?: { chord: ChordSymbol | null; keyRoot: string; keyMode: KeyMode; onChange: (c: ChordSymbol) => void };
  /** Hides the toolbar while another chord editor (the add-chords picker) has the screen. */
  suspended?: boolean;
  onExitEdit: () => void;
}

const MENU_BG = "color-mix(in oklch, var(--paper-shade) 78%, var(--cocoa-soft))";

const ANIM_STYLE: React.CSSProperties = {
  transitionProperty: "transform, opacity",
  transitionDuration: "400ms",
  transitionTimingFunction: "cubic-bezier(0.4, 0, 0.2, 1)",
};

/** A single d-pad direction button. */
function DPadButton({
  icon,
  label,
  onClick,
  disabled,
  className,
}: {
  icon: React.ReactNode;
  label: string;
  onClick?: () => void;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <Button
      size="icon"
      variant="ghost"
      disabled={disabled}
      onClick={onClick}
      aria-label={label}
      title={label}
      className={cn("h-8 w-8 rounded-md", className)}
    >
      {icon}
    </Button>
  );
}

export function FloatingChordToolbar({
  mode,
  hideTrigger = false,
  autoExpandOnContext = true,
  activeChord,
  selectedCount,
  selectedOctaves,
  canShiftLeft,
  canShiftRight,
  onShift,
  onMoveVertical,
  canMoveUp = false,
  canMoveDown = false,
  onResize,
  onOctaveChange,
  onSelectAll,
  onClearAll,
  onEnterMultiSelect,
  onDelete,
  onCopy,
  onCut,
  canCut = false,
  canPaste = false,
  onPaste,
  pasteMode = false,
  onCancelPaste,
  onEditChord,
  onDuplicate,
  onSpice,
  quality,
  suspended = false,
  onExitEdit,
}: FloatingChordToolbarProps) {
  const isDesktop = useIsDesktop();
  const focusedEditorOpen = useUIStore((s) => s.focusedEditorOpen);
  const setToolbarExpanded = useUIStore((s) => s.setToolbarExpanded);
  const multiSelectMode = useUIStore((s) => s.multiSelectMode);
  const setMultiSelectMode = useUIStore((s) => s.setMultiSelectMode);
  const chordToolbarOpen = useUIStore((s) => s.chordToolbarOpen);
  const setChordToolbarOpen = useUIStore((s) => s.setChordToolbarOpen);
  const [expanded, setExpanded] = useState(false);
  const visible = !focusedEditorOpen && !suspended;
  // Wide screens dock the menu as a side panel, where the chord picker used to slide in.
  const panelW = useDockedPanelWidth();
  const docked = panelW > 0;
  const hasSelection = selectedCount > 0;
  const hasContext = !!activeChord || hasSelection;
  // On mobile the menu follows the selection: tapping a chord (which sets an
  // active chord) opens it and clearing the selection closes it, so a tap
  // toggles the menu. Desktop keeps the explicit open/close via the trigger
  // button and the chordToolbarOpen signal.
  const effectiveExpanded =
    visible && (expanded || pasteMode || (autoExpandOnContext && hasContext));

  useEffect(() => {
    if (chordToolbarOpen && visible) {
      setExpanded(true);
      setChordToolbarOpen(false);
    }
  }, [chordToolbarOpen, visible, setChordToolbarOpen]);

  // Multi-select resets when the menu collapses, not when it opens: the chord
  // popup's Select enters multi-select first and opens the menu right after.
  useEffect(() => {
    setToolbarExpanded(effectiveExpanded);
    if (!effectiveExpanded) setMultiSelectMode(false);
  }, [effectiveExpanded, setToolbarExpanded, setMultiSelectMode]);

  useSidePanel(docked && effectiveExpanded, panelW);

  // The docked panel starts under the header banner (Lyrics / Chords / Record) while it's on screen.
  const [menuEl, setMenuEl] = useState<HTMLDivElement | null>(null);
  const activeId = activeChord?.id;
  // On phones the menu covers the page: pad it and scroll the chord being edited clear of the menu.
  useEffect(() => {
    if (docked || !effectiveExpanded || !menuEl) return;
    const root = document.documentElement;
    const clearance = () => menuEl.offsetHeight + (hideTrigger ? 64 : 16);
    root.style.setProperty("--chord-sheet-h", `${clearance()}px`);
    const id = window.setTimeout(() => {
      if (!activeId) return;
      const el = document.querySelector<HTMLElement>(`[data-chip-anchor="${activeId}"],[data-pattern-chord="${activeId}"]`);
      if (!el) return;
      const limit = window.innerHeight - clearance() - 12;
      const rect = el.getBoundingClientRect();
      if (rect.bottom > limit) window.scrollBy({ top: rect.bottom - limit, behavior: "smooth" });
    }, 80);
    return () => {
      window.clearTimeout(id);
      root.style.removeProperty("--chord-sheet-h");
    };
  }, [docked, effectiveExpanded, menuEl, activeId, hideTrigger]);

  const [panelTop, setPanelTop] = useState(0);
  useEffect(() => {
    if (!docked || !effectiveExpanded) return;
    const update = () => {
      const bottom = document.querySelector("[data-app-header]")?.getBoundingClientRect().bottom ?? 0;
      setPanelTop(Math.max(0, Math.round(bottom)));
    };
    update();
    window.addEventListener("scroll", update, { capture: true, passive: true });
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update, { capture: true });
      window.removeEventListener("resize", update);
    };
  }, [docked, effectiveExpanded]);

  useEffect(() => () => {
    setToolbarExpanded(false);
    setMultiSelectMode(false);
  }, [setToolbarExpanded, setMultiSelectMode]);

  if (!visible) return null;

  const middleLabel = hasSelection
    ? `${selectedCount} selected`
    : multiSelectMode
      ? `${isDesktop ? "Click" : "Tap"} chords to select`
      : activeChord
        ? activeChord.display
        : `${isDesktop ? "Click" : "Tap"} a chord to edit`;
  const beatDisabled = !hasContext;
  const octaveDisplay: string =
    selectedOctaves && selectedOctaves.length > 0
      ? selectedOctaves.every((o) => o === selectedOctaves[0])
        ? String(selectedOctaves[0])
        : "*"
      : activeChord
        ? String(activeChord.octave ?? 3)
        : "3";
  const octaveDisabled = !hasContext;
  const selectAllDisabled = !activeChord && !hasSelection;
  const qualityDisabled = hasSelection || multiSelectMode || !activeChord;

  const toggleMode = () => {
    if (multiSelectMode) {
      setMultiSelectMode(false);
      onClearAll();
    } else {
      setMultiSelectMode(true);
      onEnterMultiSelect?.();
    }
  };

  const close = () => {
    setMultiSelectMode(false);
    onExitEdit();
    setExpanded(false);
  };

  const label = "text-sm font-mono-chord text-[var(--ink-soft)] dark:text-[var(--cocoa-foreground)] select-none";

  const pasteHint = (
    <div className="flex items-center gap-2 px-3 py-2">
      <ClipboardPaste className="h-4 w-4 shrink-0 text-primary" />
      <span className="text-sm font-medium text-foreground select-none">
        Select the area to paste the chords
      </span>
      <Button
        size="icon"
        variant="ghost"
        className="ml-auto h-7 w-7 shrink-0"
        onClick={onCancelPaste}
        aria-label="Cancel paste"
        title="Cancel"
      >
        <X className="h-5 w-5" />
      </Button>
    </div>
  );

  const header = (
    <div className="flex items-center gap-1 border-b px-3 py-1.5">
      <span className="flex-1 text-center text-base font-display font-bold select-none truncate dark:text-[var(--cocoa-foreground)] text-foreground">
        Edit Chord
      </span>
      {onEditChord && !docked && (
        <Button size="icon" variant="ghost" className="h-7 w-7 shrink-0" disabled={!activeChord} onClick={onEditChord} aria-label="Edit chord" title="Type a chord">
          <Pencil className="h-5 w-5" />
        </Button>
      )}
      {onDuplicate && (
        <Button size="icon" variant="ghost" className="h-7 w-7 shrink-0" disabled={!hasContext} onClick={onDuplicate} aria-label="Duplicate chord" title="Duplicate chord">
          <Copy className="h-5 w-5" />
        </Button>
      )}
      {onSpice && (
        <Button size="icon" variant="ghost" className="h-7 w-7 shrink-0" disabled={!activeChord} onClick={onSpice} aria-label="Spice" title="Spice">
          <Sparkles className="h-5 w-5" />
        </Button>
      )}
      <Button size="icon" variant="ghost" className="h-7 w-7 shrink-0" onClick={close} aria-label="Close toolbar">
        <X className="h-5 w-5" />
      </Button>
    </div>
  );

  const sectionHead = (text: string) => (
    <div className="px-3 pb-1 pt-2.5 text-[11px] font-bold uppercase tracking-wide text-[var(--ink-soft)] dark:text-[var(--cocoa-foreground)] select-none">{text}</div>
  );

  const current = quality?.chord?.display;
  const inKey = quality && (
    <div className="mt-2 grid grid-cols-4 gap-1.5" role="group" aria-label="Chords in key">
      {nashvilleLadder(quality.keyRoot, quality.keyMode).map(({ chord, numeral }) => {
        const colors = getChordColorClasses(chord);
        const isCurrent = chord.display === current;
        return (
          <button
            key={numeral}
            type="button"
            disabled={qualityDisabled}
            onClick={() => quality.onChange(chord)}
            aria-pressed={isCurrent}
            className={cn(
              "flex flex-col items-start rounded-lg px-2 py-1 text-left noise-texture-chip transition-shadow disabled:opacity-40",
              colors.className,
              isCurrent && "ring-2 ring-primary",
            )}
            style={colors.style}
          >
            <span className="font-mono-chord text-sm font-semibold leading-tight">{chord.display}</span>
            <span className="text-[10px] leading-tight opacity-70">{numeral}</span>
          </button>
        );
      })}
    </div>
  );

  // Two groups: Chord Type (rolodex + chords in key) and Select and Move.
  const bento = (
    <div className="flex flex-col">
      {quality && (
        <div className="px-3 pb-3">
          {sectionHead("Chord Type")}
          <div className="-mx-3 px-3">
            <ChordQualityRoller chord={quality.chord} keyRoot={quality.keyRoot} keyMode={quality.keyMode} disabled={qualityDisabled} onChange={quality.onChange} />
            {inKey}
          </div>
        </div>
      )}
      <div className="border-t">{sectionHead("Select and Move")}</div>
      <div className="flex items-center gap-1 border-y px-3 py-2 bg-[var(--paper-shade-soft)] dark:bg-[var(--ink-soft)]">
        <span className={cn("mr-auto truncate", label)}>{hasSelection || multiSelectMode ? middleLabel : "Select"}</span>
        <Button
          size="icon"
          variant="ghost"
          className={cn(
            "h-8 w-8",
            multiSelectMode && "bg-[var(--ink-soft)] text-[var(--paper-card)] hover:bg-[var(--ink-soft)] hover:text-[var(--paper-card)]",
          )}
          onClick={toggleMode}
          aria-label={multiSelectMode ? "Exit multi-select mode" : "Enter multi-select mode"}
          title={multiSelectMode ? "Exit multi-select" : "Multi-select"}
        >
          <CheckSquare className="h-5 w-5" />
        </Button>
        <Button
          size="icon"
          variant="ghost"
          className="h-8 w-8"
          disabled={selectAllDisabled}
          onClick={onSelectAll}
          aria-label={mode === "progression" ? "Select all chords in block" : "Select all chords in line"}
          title="Select all"
        >
          <ListChecks className="h-5 w-5" />
        </Button>
        <Button size="icon" variant="ghost" className="h-8 w-8" disabled={!hasContext} onClick={hasContext ? onCopy : undefined} aria-label="Copy selected chord(s)" title="Copy">
          <Copy className="h-5 w-5" />
        </Button>
        <Button size="icon" variant="ghost" className={cn("h-8 w-8", !canCut && "opacity-40")} disabled={!canCut} onClick={canCut ? onCut : undefined} aria-label="Cut selected chord(s)" title="Cut">
          <Scissors className="h-5 w-5" />
        </Button>
        <Button size="icon" variant="ghost" className={cn("h-8 w-8", !canPaste && "opacity-40")} disabled={!canPaste} onClick={canPaste ? onPaste : undefined} aria-label="Paste chord(s)" title="Paste">
          <ClipboardPaste className="h-5 w-5" />
        </Button>
      </div>

      <div className="flex items-stretch">
        <div role="group" aria-label="Move chord" className="flex shrink-0 flex-col items-center justify-center gap-1 border-r px-2">
          <div className="grid place-items-center" style={{ gridTemplateColumns: "repeat(3, 2rem)", gridTemplateRows: "repeat(3, 2rem)" }}>
            <span />
            <DPadButton
              icon={<ChevronUp className="h-6 w-6" />}
              label={mode === "lyrics" ? "Move to row above" : "Move to previous block"}
              disabled={!hasContext || !canMoveUp}
              onClick={() => onMoveVertical?.(-1)}
            />
            <span />
            <DPadButton icon={<ChevronLeft className="h-6 w-6" />} label="Move earlier" disabled={!hasContext || !canShiftLeft} onClick={() => onShift(-1)} />
            <span />
            <DPadButton icon={<ChevronRight className="h-6 w-6" />} label="Move later" disabled={!hasContext || !canShiftRight} onClick={() => onShift(1)} />
            <span />
            <DPadButton
              icon={<ChevronDown className="h-6 w-6" />}
              label={mode === "lyrics" ? "Move to row below" : "Move to next block"}
              disabled={!hasContext || !canMoveDown}
              onClick={() => onMoveVertical?.(1)}
            />
            <span />
          </div>
        </div>

        <div className="flex min-w-0 flex-1 flex-col divide-y">
          <div className="flex items-center gap-1 px-3 py-2">
            <span className={cn("mr-auto", label)}>Length</span>
            <Button size="icon" variant="ghost" className="h-8 w-8" disabled={beatDisabled} onClick={() => onResize?.(-0.5)} aria-label="Decrease beat length" title="-½ beat">
              <Minus className="h-5 w-5" />
            </Button>
            <span className="w-9 text-center text-sm font-mono-chord text-muted-foreground dark:text-[var(--cocoa-foreground)] select-none">
              {activeChord?.lengthBeats !== undefined
                ? `${Number.isInteger(activeChord.lengthBeats) ? activeChord.lengthBeats : activeChord.lengthBeats.toFixed(1)}b`
                : "—"}
            </span>
            <Button size="icon" variant="ghost" className="h-8 w-8" disabled={beatDisabled} onClick={() => onResize?.(0.5)} aria-label="Increase beat length" title="+½ beat">
              <Plus className="h-5 w-5" />
            </Button>
          </div>
          <div className="flex items-center gap-2 px-3 py-2">
            <span className={cn("mr-auto", label)}>Chord Octave</span>
            <Select value={octaveDisplay === "*" ? undefined : octaveDisplay} disabled={octaveDisabled} onValueChange={(v) => onOctaveChange?.(Number(v))}>
              <SelectTrigger className="h-8 w-16 rounded-lg border-0 bg-[var(--paper-shade)] text-sm font-mono-chord shadow-none focus:ring-0 focus:ring-offset-0 dark:text-[var(--ink)]">
                <SelectValue>{octaveDisplay}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                {[2, 3, 4, 5, 6].map((o) => (
                  <SelectItem key={o} value={String(o)} className="text-sm font-mono-chord">
                    {o}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="flex items-center justify-center border-l px-2">
          <Button
            size="icon"
            variant="ghost"
            className={cn("h-10 w-10 text-destructive hover:text-destructive hover:bg-destructive/10", !hasContext && "opacity-50 cursor-not-allowed")}
            aria-disabled={!hasContext}
            onClick={hasContext ? onDelete : undefined}
            aria-label="Delete selected chord(s)"
            title="Delete"
          >
            <Trash2 className="h-6 w-6" />
          </Button>
        </div>
      </div>
    </div>
  );

  if (docked) {
    // Portalled: a transformed ancestor would otherwise pin "fixed" to itself.
    return createPortal(
      <aside
        data-chord-keep
        role="toolbar"
        aria-label="Chord editing toolbar"
        style={{ ...ANIM_STYLE, width: panelW, top: panelTop, background: MENU_BG }}
        className={cn(
          "fixed bottom-0 right-0 z-[55] flex flex-col overflow-y-auto border-l shadow-lg",
          panelTop > 0 && "rounded-tl-2xl border-t",
          "dark:!bg-[var(--cocoa-soft)] dark:text-[var(--cocoa-foreground)]",
          effectiveExpanded ? "translate-x-0 opacity-100" : "translate-x-full opacity-0 pointer-events-none",
        )}
      >
        {pasteMode ? pasteHint : (
          <>
            {header}
            {bento}
          </>
        )}
      </aside>,
      document.body,
    );
  }

  return (
    <div data-chord-keep className={cn("fixed inset-x-0 z-[55] h-0 pointer-events-none", hideTrigger ? "bottom-16" : "bottom-4")}>
      {!hideTrigger && (
        <button
          type="button"
          aria-label="Open chord editing toolbar"
          onClick={() => setExpanded(true)}
          style={ANIM_STYLE}
          className={cn(
            "absolute bottom-0 right-4 origin-bottom-right pointer-events-auto",
            "h-10 w-10 rounded-full flex items-center justify-center btn-sculpt-amber",
            expanded ? "scale-0 opacity-0 pointer-events-none" : "scale-100 opacity-100",
          )}
        >
          <Pencil className="h-6 w-6" />
        </button>
      )}

      <div
        ref={setMenuEl}
        role="toolbar"
        aria-label="Chord editing toolbar"
        style={{ ...ANIM_STYLE, background: MENU_BG }}
        className={cn(
          "absolute bottom-0 left-1/2 -translate-x-1/2 origin-bottom pointer-events-auto",
          "rounded-2xl border dark:!bg-[var(--cocoa-soft)] dark:text-[var(--cocoa-foreground)] shadow-lg overflow-y-auto",
          "w-[22rem] max-w-[calc(100vw-2rem)] max-h-[calc(100dvh-8rem)]",
          effectiveExpanded ? "scale-100 opacity-100" : "scale-0 opacity-0 pointer-events-none",
        )}
      >
        {pasteMode ? pasteHint : (
          <>
            {header}
            {bento}
          </>
        )}
      </div>
    </div>
  );
}
