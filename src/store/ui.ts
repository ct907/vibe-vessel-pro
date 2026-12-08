import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { ChordSymbol } from "@/lib/music/chords";

/**
 * Lightweight global UI state. Tracks whether the FocusedChordEditor
 * (used by both LyricsTab and ProgressionsTab) is open so reflow watchdogs
 * can pause without coupling to window events. Also tracks whether the
 * floating chord toolbar is expanded so the tab switcher can block tab
 * changes while the user is mid-edit.
 */
export interface WhyChordRequest {
  chord: ChordSymbol;
  /** When present, the sheet's "Replace in song" action targets this chord. */
  patternId?: string;
  chordId?: string;
  /** Next chord in the progression sequence — enables the Transition feel section. */
  nextChord?: ChordSymbol;
}

export type TabName = "lyrics" | "chords" | "progressions" | "recordings" | "voicekey";

/** Direction A primary navigation: Capture (write) ↔ Refine (arrange). */
export interface LineClip {
  mode: "lyrics" | "chords" | "both";
  items: { text: string; chords: { chord: ChordSymbol; slotIndex: number }[] }[];
}

export type AppMode = "write" | "arrange";
/** Arrange sub-view, chosen in the song-meta row. */
export type ArrangeView = "track" | "chords";

export interface ClipboardChord {
  chord: ChordSymbol;
  lengthBeats?: number;
  /** Source chord was progression-only (no lyric anchor). Paste/duplicate in
   *  the Progression tab reproduces it as lyricless rather than materializing a
   *  lyric placement, respecting the user's choice to add lyrics later. */
  lyricless?: boolean;
}

/** How the Add Chords wrapper takes input: the T9 keypad or the text field. */
export type ChordInputMode = "jam" | "type";

/** Slot/chord the open chord sheet is currently aimed at, so rows can highlight it. */
export interface FocusedEditorTarget {
  lineId?: string;
  patternId?: string;
  slotIndex?: number;
  chordId?: string;
}

interface UIState {
  focusedEditorOpen: boolean;
  setFocusedEditorOpen: (open: boolean) => void;
  focusedEditorTarget: FocusedEditorTarget | null;
  setFocusedEditorTarget: (t: FocusedEditorTarget | null) => void;
  toolbarExpanded: boolean;
  setToolbarExpanded: (open: boolean) => void;
  multiSelectMode: boolean;
  setMultiSelectMode: (v: boolean) => void;
  whyChord: WhyChordRequest | null;
  setWhyChord: (req: WhyChordRequest | null) => void;
  activeTab: TabName | null;
  setActiveTab: (tab: TabName | null) => void;
  /** Section that last held the caret; "Add" inserts after it. Not persisted. */
  /** Lyric line that last held the caret. Not persisted. */
  activeLineId: string | null;
  setActiveLineId: (id: string | null) => void;
  /** Lines picked for copy / cut / move, inside one section. Rows show checkboxes while this is set. */
  lineSel: { sectionId: string; ids: string[] } | null;
  setLineSel: (sel: { sectionId: string; ids: string[] } | null) => void;
  /** True while the user is choosing where the selected lines should land. */
  movingLines: boolean;
  setMovingLines: (v: boolean) => void;
  /** Line whose Spice sheet should open (set by the chord toolbar). */
  spiceLineId: string | null;
  setSpiceLineId: (id: string | null) => void;
  /** A clip to select when Record view opens, set by tapping an audio chip. */
  pendingClip: { trackId: string; blobId: string } | null;
  setPendingClip: (c: { trackId: string; blobId: string } | null) => void;
  /** A section dialog to open, asked for by the Edit panel; the section consumes and clears it. */
  sectionRequest: { sectionId: string; kind: "keyChange" | "sound" | "rename" } | null;
  setSectionRequest: (r: { sectionId: string; kind: "keyChange" | "sound" | "rename" } | null) => void;
  /** What was last copied: lyrics, chords or both, as per-line items. */
  lineClip: LineClip | null;
  setLineClip: (c: LineClip | null) => void;
  /** Chords view: deletes the focused line's block (with undo); null when nothing deletable is focused. Set by the Chords view, used by the Edit panel. */
  /** Chords view sound-layer lanes: Split cuts a tapped clip at the nearest bar line. */
  layerSplitTool: boolean;
  setLayerSplitTool: (on: boolean) => void;
  focusedBlockDelete: (() => void) | null;
  setFocusedBlockDelete: (fn: (() => void) | null) => void;
  activeSectionId: string | null;
  setActiveSectionId: (id: string | null) => void;
  mode: AppMode;
  setMode: (m: AppMode) => void;
  arrangeView: ArrangeView;
  setArrangeView: (v: ArrangeView) => void;
  /** One-shot signal: the chord popup's Move / Select request FloatingChordToolbar to expand. */
  chordToolbarOpen: boolean;
  setChordToolbarOpen: (v: boolean) => void;
  /** Chord clipboard shared across tabs. */
  chordClipboard: ClipboardChord[];
  setChordClipboard: (chords: ClipboardChord[]) => void;
  /** Last-used Add Chords tab; reopens whenever a row is tapped to add chords. Persisted. */
  chordInputMode: ChordInputMode;
  setChordInputMode: (m: ChordInputMode) => void;
}

export const useUIStore = create<UIState>()(persist((set) => ({
  focusedEditorOpen: false,
  setFocusedEditorOpen: (open) => set({ focusedEditorOpen: open }),
  focusedEditorTarget: null,
  setFocusedEditorTarget: (focusedEditorTarget) => set({ focusedEditorTarget }),
  toolbarExpanded: false,
  setToolbarExpanded: (open) => set({ toolbarExpanded: open }),
  multiSelectMode: false,
  setMultiSelectMode: (v) => set({ multiSelectMode: v }),
  whyChord: null,
  setWhyChord: (req) => set({ whyChord: req }),
  activeTab: null,
  setActiveTab: (tab) => set({ activeTab: tab }),
  activeLineId: null,
  setActiveLineId: (activeLineId) => set({ activeLineId }),
  lineSel: null,
  setLineSel: (lineSel) => set({ lineSel }),
  movingLines: false,
  setMovingLines: (movingLines) => set({ movingLines }),
  spiceLineId: null,
  setSpiceLineId: (spiceLineId) => set({ spiceLineId }),
  pendingClip: null,
  setPendingClip: (pendingClip) => set({ pendingClip }),
  sectionRequest: null,
  setSectionRequest: (sectionRequest) => set({ sectionRequest }),
  lineClip: null,
  setLineClip: (lineClip) => set({ lineClip }),
  layerSplitTool: false,
  setLayerSplitTool: (layerSplitTool) => set({ layerSplitTool }),
  focusedBlockDelete: null,
  setFocusedBlockDelete: (focusedBlockDelete) => set({ focusedBlockDelete }),
  activeSectionId: null,
  setActiveSectionId: (activeSectionId) => set({ activeSectionId }),
  mode: "write",
  setMode: (mode) => set({ mode }),
  arrangeView: "track",
  setArrangeView: (arrangeView) => set({ arrangeView }),
  chordToolbarOpen: false,
  setChordToolbarOpen: (v) => set({ chordToolbarOpen: v }),
  chordClipboard: [],
  setChordClipboard: (chords) => set({ chordClipboard: chords }),
  chordInputMode: "type",
  setChordInputMode: (chordInputMode) => set({ chordInputMode }),
}), {
  name: "felt:ui:v1",
  partialize: (s) => ({ chordInputMode: s.chordInputMode }),
}));

