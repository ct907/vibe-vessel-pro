import { useEffect, useRef, useState, type RefObject } from "react";
import { nanoid } from "nanoid";
import { toast } from "sonner";
import { LayerFillMenu } from "@/components/progressions/SoundLayers";
import { Layers } from "lucide-react";
import { ArrowDown, ArrowUp, Copy, MoveVertical, Pencil, Plus, Scissors, SplitSquareVertical, Trash2, X, ClipboardPaste, KeyRound, SlidersHorizontal, NotebookPen, Type } from "lucide-react";
import { copyLines, cutLines, deleteLines, pasteLines, songLines } from "@/lib/line-clipboard";
import { TimeSigPicker } from "@/components/song/TimeSigPicker";
import { SECTION_COLOR_KEYS } from "@/components/section/SectionColorPicker";
import { useTakesStore } from "@/store/takes";
import { useSongStore, type SectionType } from "@/store/song";
import { useUIStore } from "@/store/ui";
import { addTakeCopyAsClip, clipEndSec, useRecordingsStore } from "@/store/recordings";
import { startRecording, type RecorderHandle } from "@/lib/audio/recorder";
import { scheduleCountIn } from "@/lib/audio/metronome";
import { useMetronomeStore } from "@/store/metronome";
import { ensureTempo } from "@/components/common/TempoGateDialog";
import { putAudioBlob } from "@/lib/audio/blob-store";
import { getAudioContext } from "@/lib/audio/context";
import { useIsDesktop } from "@/hooks/use-mobile";

interface Props {
  /** When provided, recording completion routes here instead of the takes library (Arrange mode). */
  onRecordComplete?: (blobId: string, durationSec: number, mime: string) => void;
  /** Called when Add is used, so the parent can reveal its card-gated editor. */
  onEditorAction?: () => void;
  /** Called as a take starts, so the parent can reveal its recordings area. */
  onRecordStart?: () => void;
  /** Lets a coach mark point at Record Voice. */
  recordButtonRef?: RefObject<HTMLButtonElement | null>;
}

const SECTION_TYPES: SectionType[] = ["verse", "chorus", "pre-chorus", "bridge", "intro", "instrumental"];

const START_RECORDING_EVENT = "write:start-recording";

const fmtElapsed = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

// Shorter than this is a double-tap, not an idea — don't save a silent 0:00 take.
const MIN_TAKE_MS = 600;

/** Focus a lyric line (the song's first if no id) once it mounts — a new section or editor renders a frame or two after the state change. */
export function focusLyricLine(lineId?: string) {
  let tries = 0;
  const tick = () => {
    const el = document.querySelector<HTMLTextAreaElement>(lineId ? `[data-lyric-input="${lineId}"]` : "[data-lyric-input]");
    if (el) {
      el.focus();
      return;
    }
    if (++tries < 10) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

/** Ask the mounted sticky bar to start recording, as if its Record button was pressed. */
export function requestStickyBarRecording() {
  window.dispatchEvent(new CustomEvent(START_RECORDING_EVENT));
}

export function WriteStickyBar({ onRecordComplete, onEditorAction, onRecordStart, recordButtonRef }: Props) {
  const addTake = useTakesStore((s) => s.addTake);
  const addSection = useSongStore((s) => s.addSection);
  const trackIsRecording = useRecordingsStore((s) => s.isRecording);

  const recorderRef = useRef<RecorderHandle | null>(null);
  const recordStartedAtRef = useRef(0);
  const [starting, setStarting] = useState(false);
  const startingRef = useRef(false);
  const [recording, setRecording] = useState(false);
  const [pending, setPending] = useState(false);
  const [level, setLevel] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [addSectionOpen, setAddSectionOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const inLyrics = useUIStore((s) => s.mode === "write");
  const inChords = useUIStore((s) => s.mode === "arrange" && s.arrangeView === "chords");
  const canEdit = inLyrics || inChords;
  const focusedBlockDelete = useUIStore((s) => s.focusedBlockDelete);
  const layerSplitTool = useUIStore((s) => s.layerSplitTool);
  useEffect(() => {
    if (!inChords && useUIStore.getState().layerSplitTool) useUIStore.getState().setLayerSplitTool(false);
  }, [inChords]);
  const activeSectionId = useUIStore((s) => s.activeSectionId);
  const sections = useSongStore((s) => s.sections);
  const active = sections.find((x) => x.id === activeSectionId) ?? null;
  const activeIndex = active ? sections.indexOf(active) : -1;
  const lineSel = useUIStore((s) => s.lineSel);
  const movingLines = useUIStore((s) => s.movingLines);
  const lineClip = useUIStore((s) => s.lineClip);
  const activeLineId = useUIStore((s) => s.activeLineId);
  const splitIndex = active && activeLineId ? active.lines.findIndex((l) => l.id === activeLineId) : -1;
  const selSection = lineSel ? sections.find((x) => x.id === lineSel.sectionId) : undefined;
  const lastSelected = lineSel?.ids.length ? songLines().filter((x) => lineSel.ids.includes(x.lineId)).pop() : undefined;
  const keepFocus = (e: React.SyntheticEvent) => e.preventDefault();

  // Pin the bar to the top of the on-screen keyboard instead of the layout
  // viewport bottom (where `fixed bottom-0` leaves it stranded behind/above the
  // keyboard with a large gap). Same visualViewport overlap math the chord
  // picker and rhyme sheets use.
  const [keyboardOffset, setKeyboardOffset] = useState(0);
  useEffect(() => {
    if (typeof window === "undefined") return;
    const vv = window.visualViewport;
    if (!vv) return;
    const update = () => {
      const overlap = window.innerHeight - (vv.height + vv.offsetTop);
      setKeyboardOffset(overlap > 0 ? overlap : 0);
    };
    update();
    vv.addEventListener("resize", update);
    vv.addEventListener("scroll", update);
    return () => {
      vv.removeEventListener("resize", update);
      vv.removeEventListener("scroll", update);
    };
  }, []);

  // Live elapsed-time readout so the user knows how long a take has been rolling.
  useEffect(() => {
    if (!recording) {
      setElapsed(0);
      return;
    }
    const startedAt = Date.now();
    const id = setInterval(() => setElapsed(Math.floor((Date.now() - startedAt) / 1000)), 250);
    return () => clearInterval(id);
  }, [recording]);

  const start = async () => {
    // A second tap while the mic is still opening would start a second recorder.
    if (startingRef.current || recorderRef.current) return;
    startingRef.current = true;
    setStarting(true);
    try {
      if (!(await ensureTempo())) return;
      const ac = getAudioContext();
      if (ac.state === "suspended") await ac.resume();
      if (useMetronomeStore.getState().countIn) {
        const { bpm, beatsPerBar } = useSongStore.getState().meta;
        const endAt = ac.currentTime + 0.1 + (beatsPerBar * 60) / bpm;
        scheduleCountIn({ bpm, beatsPerBar, volume: Math.max(0.4, useMetronomeStore.getState().volume), endAt });
        await new Promise((r) => setTimeout(r, (endAt - ac.currentTime) * 1000));
      }
      const handle = await startRecording({ onLevel: setLevel });
      recorderRef.current = handle;
      recordStartedAtRef.current = Date.now();
      setRecording(true);
      onRecordStart?.();
    } catch {
      // mic permission denied or device unavailable — tell the user so they
      // don't think the app is broken at the moment they're trying to capture.
      toast.error("Can't access the microphone", {
        description: "Allow mic access in your browser settings, then try again.",
      });
    } finally {
      startingRef.current = false;
      setStarting(false);
    }
  };

  const stop = async () => {
    const handle = recorderRef.current;
    if (!handle) return;
    recorderRef.current = null;
    setRecording(false);
    setLevel(0);
    if (Date.now() - recordStartedAtRef.current < MIN_TAKE_MS) {
      handle.cancel();
      toast("Recording too short to keep", { description: "Press Record, play your idea, then press Stop." });
      return;
    }
    setPending(true);
    try {
      const { blob, durationSec, mime } = await handle.stop();
      const blobId = nanoid();
      await putAudioBlob(blobId, blob);
      if (onRecordComplete) {
        onRecordComplete(blobId, durationSec, mime);
      } else {
        // Keep the take (star, rename, detect chords) and also lay a copy on the song's
        // timeline, so the audio shows up on the sections it crosses.
        const takeId = addTake({ blobId, durationSec, mime });
        const rec = useRecordingsStore.getState();
        const trackId = rec.tracks[0]?.id ?? rec.addTrack();
        const take = useTakesStore.getState().takes.find((t) => t.id === takeId);
        if (trackId && take) {
          const track = useRecordingsStore.getState().tracks.find((t) => t.id === trackId);
          const startSec = track ? track.clips.reduce((m, c) => Math.max(m, clipEndSec(c)), 0) : 0;
          void addTakeCopyAsClip(trackId, take, startSec);
        }
      }
    } catch {
      toast.error("Couldn't save that recording", {
        description: "Something went wrong storing the audio. Please try recording again.",
      });
    } finally {
      setPending(false);
    }
  };

  const toggle = () => {
    if (recording) stop();
    else start();
  };

  // Phone locked or app backgrounded mid-take: finalize and save instead of
  // letting the browser kill the recorder and lose the audio.
  const stopRef = useRef(stop);
  stopRef.current = stop;
  useEffect(() => {
    const onHide = () => {
      if (document.hidden && recorderRef.current) void stopRef.current();
    };
    document.addEventListener("visibilitychange", onHide);
    return () => document.removeEventListener("visibilitychange", onHide);
  }, []);

  // Capture intents from the homepage start a take through here.
  useEffect(() => {
    const onRequest = () => {
      if (recorderRef.current || pending || useRecordingsStore.getState().isRecording) return;
      void start();
    };
    window.addEventListener(START_RECORDING_EVENT, onRequest);
    return () => window.removeEventListener(START_RECORDING_EVENT, onRequest);
  }, [pending]);

  // A new section gets the caret straight away, so the writer keeps typing.
  const addSectionAndFocus = (type: SectionType) => {
    onEditorAction?.();
    const active = useUIStore.getState().activeSectionId;
    const id = addSection(type, undefined, active);
    useUIStore.getState().setActiveSectionId(id);
    setAddSectionOpen(false);
    const lineId = useSongStore.getState().sections.find((s) => s.id === id)?.lines[0]?.id;
    if (lineId) focusLyricLine(lineId);
  };

  return (
    <div
      data-edit-bar
      className="fixed left-0 right-0 z-[45] transition-[bottom] duration-150"
      style={{
        bottom: keyboardOffset,
        right: "var(--side-panel-w, 0px)",
        paddingBottom: keyboardOffset > 0 ? 0 : "env(safe-area-inset-bottom, 0px)",
      }}
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 bottom-0 -top-6"
        style={{
          background: "color-mix(in oklch, var(--paper) 55%, transparent)",
          backdropFilter: "blur(12px)",
          WebkitBackdropFilter: "blur(12px)",
          maskImage: "linear-gradient(to top, black, rgb(0 0 0 / 0.2))",
          WebkitMaskImage: "linear-gradient(to top, black, rgb(0 0 0 / 0.2))",
        }}
      />
      {/* Full width on mobile; capped and centered on tablet/desktop. */}
      <div className="relative mx-auto w-full max-w-[420px]">
        {/* Section type picker — full-width bar on mobile; a centered floating
            card above the bar on desktop. */}
        {inLyrics && movingLines && lineSel && (
          <div className="flex items-center justify-between gap-3 px-4 py-3 md:rounded-2xl" style={{ background: "var(--cocoa-deep)" }} onMouseDown={keepFocus}>
            <span className="type-label font-semibold text-white">
              Moving {lineSel.ids.length} {lineSel.ids.length === 1 ? "line" : "lines"} · tap where to drop
            </span>
            <button type="button" onClick={() => useUIStore.getState().setMovingLines(false)} className="btn-sculpt-cream inline-flex h-9 items-center rounded-lg px-3 type-label font-semibold">
              Cancel
            </button>
          </div>
        )}
        {inLyrics && !movingLines && lineSel && selSection && (
          <div
            className="animate-in slide-in-from-bottom-2 duration-200 md:absolute md:bottom-full md:left-1/2 md:-translate-x-1/2 md:mb-3 md:rounded-2xl md:border md:border-border/60 md:shadow-lg"
            style={{ background: "var(--cocoa-deep)" }}
            onMouseDown={keepFocus}
          >
            <div className="flex w-full flex-col gap-2 px-4 pt-3 pb-3 md:max-w-md">
              <div className="flex items-center justify-between">
                <span className="type-label font-semibold text-white">
                  {lineSel.ids.length === 0 ? "Tick the lines you want" : `${lineSel.ids.length} ${lineSel.ids.length === 1 ? "line" : "lines"} selected`}
                </span>
                <div className="flex items-center gap-2">
                  <button type="button" onClick={() => useUIStore.getState().setLineSel({ sectionId: selSection.id, ids: [...new Set([...lineSel.ids, ...selSection.lines.filter((l) => !l._isChordOverflow).map((l) => l.id)])] })} className="type-label font-semibold text-white/80 underline">
                    Select all
                  </button>
                  <button type="button" aria-label="Done selecting" onClick={() => useUIStore.getState().setLineSel(null)} className="btn-sculpt-cream inline-flex h-8 items-center rounded-lg px-3 type-label font-semibold">
                    Done
                  </button>
                </div>
              </div>
              {lineSel.ids.length > 0 && (
                <>
                  {(["Copy", "Cut"] as const).map((verb) => (
                    <div key={verb} className="flex items-center gap-2">
                      <span className="w-10 type-label text-white/70">{verb}</span>
                      {(["lyrics", "chords", "both"] as const).map((m) => (
                        <button
                          key={m}
                          type="button"
                          aria-label={`${verb} ${m}`}
                          onClick={() => {
                            if (verb === "Copy") copyLines(lineSel.ids, m);
                            else cutLines(lineSel.ids, m);
                          }}
                          className="btn-sculpt-cream inline-flex h-9 flex-1 items-center justify-center gap-1 rounded-lg type-label font-semibold capitalize"
                        >
                          {verb === "Cut" && m === "both" ? <Scissors className="h-3.5 w-3.5" /> : null}
                          {m}
                        </button>
                      ))}
                    </div>
                  ))}
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      aria-label="Paste"
                      disabled={!lineClip || !lastSelected}
                      onClick={() => {
                        const created = lastSelected ? pasteLines(lastSelected.sectionId, lastSelected.lineId) : [];
                        if (created.length && lastSelected) useUIStore.getState().setLineSel({ sectionId: lastSelected.sectionId, ids: created });
                      }}
                      className="btn-sculpt-cream inline-flex h-9 flex-1 items-center justify-center gap-1 rounded-lg type-label font-semibold disabled:opacity-40"
                    >
                      <ClipboardPaste className="h-3.5 w-3.5" />Paste{lineClip ? ` ${lineClip.mode}` : ""}
                    </button>
                    <button type="button" aria-label="Move lines" onClick={() => useUIStore.getState().setMovingLines(true)} className="btn-sculpt-amber inline-flex h-9 flex-1 items-center justify-center gap-1 rounded-lg type-label font-semibold">
                      <MoveVertical className="h-3.5 w-3.5" />Move
                    </button>
                    <button
                      type="button"
                      aria-label="Delete lines"
                      onClick={() => { deleteLines(lineSel.ids, "both"); useUIStore.getState().setLineSel(null); }}
                      className="inline-flex h-9 flex-1 items-center justify-center gap-1 rounded-lg bg-destructive type-label font-semibold text-[var(--destructive-foreground)]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />Delete
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        )}
        {inChords && layerSplitTool && (
          <div className="flex items-center justify-between gap-2 px-4 py-2 md:mx-auto md:mb-2 md:max-w-md md:rounded-2xl" style={{ background: "var(--cocoa-deep)" }}>
            <span className="type-label text-white/85"><Scissors className="mr-1 inline h-4 w-4" />Split clips: tap a layer clip at a bar line</span>
            <button type="button" onClick={() => useUIStore.getState().setLayerSplitTool(false)} className="btn-sculpt-cream inline-flex h-8 items-center rounded-lg px-3 type-label font-semibold">
              Done
            </button>
          </div>
        )}
        {editOpen && active && canEdit && !lineSel && (
          <div
            className="animate-in slide-in-from-bottom-2 duration-200 md:absolute md:bottom-full md:left-1/2 md:-translate-x-1/2 md:mb-3 md:rounded-2xl md:border md:border-border/60 md:shadow-lg"
            style={{ background: "var(--cocoa-deep)" }}
            onMouseDown={keepFocus}
          >
            <div className="flex w-full flex-col gap-3 px-4 pt-4 pb-3 md:max-w-md md:py-3">
              <div className="flex flex-wrap items-center justify-center gap-2">
                {(["verse", "chorus", "pre-chorus", "bridge", "intro", "outro", "instrumental"] as SectionType[]).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => useSongStore.getState().updateSection(active.id, { type: t })}
                    aria-pressed={active.type === t}
                    className={"inline-flex items-center rounded-lg px-3 h-9 type-label font-semibold capitalize " + (active.type === t ? "btn-sculpt-amber" : "btn-sculpt-cream")}
                  >
                    {t === "pre-chorus" ? "Pre-Chorus" : t}
                  </button>
                ))}
                {inLyrics && (
                <button
                  type="button"
                  onClick={() => { setEditOpen(false); useUIStore.getState().setSectionRequest({ sectionId: active.id, kind: "rename" }); }}
                  aria-pressed={active.type === "custom"}
                  className={"inline-flex items-center gap-1 rounded-lg px-3 h-9 type-label font-semibold " + (active.type === "custom" ? "btn-sculpt-amber" : "btn-sculpt-cream")}
                >
                  <Type className="h-4 w-4" />{active.type === "custom" ? "Rename…" : "Custom…"}
                </button>
                )}
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2">
                <TimeSigPicker sectionId={active.id} className="btn-sculpt-cream border-0 w-[88px]" />
                {inLyrics && (
                <button
                  type="button"
                  disabled={activeIndex <= 0}
                  title={activeIndex <= 0 ? "Key changes start from the second section" : undefined}
                  onClick={() => { setEditOpen(false); useUIStore.getState().setSectionRequest({ sectionId: active.id, kind: "keyChange" }); }}
                  className="btn-sculpt-cream inline-flex h-9 items-center gap-1 rounded-lg px-3 type-label font-semibold disabled:opacity-40"
                >
                  <KeyRound className="h-4 w-4" />Key change
                </button>
                )}
                {inLyrics && (
                <button
                  type="button"
                  onClick={() => { setEditOpen(false); useUIStore.getState().setSectionRequest({ sectionId: active.id, kind: "sound" }); }}
                  className="btn-sculpt-cream inline-flex h-9 items-center gap-1 rounded-lg px-3 type-label font-semibold"
                >
                  <SlidersHorizontal className="h-4 w-4" />Sound
                </button>
                )}
                <button
                  type="button"
                  aria-pressed={!!active.notesOpen}
                  onClick={() => useSongStore.getState().setSectionNotesOpen(active.id, !active.notesOpen)}
                  className={"inline-flex h-9 items-center gap-1 rounded-lg px-3 type-label font-semibold " + (active.notesOpen ? "btn-sculpt-amber" : "btn-sculpt-cream")}
                >
                  <NotebookPen className="h-4 w-4" />Notes
                </button>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-1.5">
                {SECTION_COLOR_KEYS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    aria-label={`Set color ${c}`}
                    onClick={() => useSongStore.getState().setSectionColor(active.id, c)}
                    className={"h-7 w-7 rounded-md border border-white/30 " + (active.color === c ? "ring-2 ring-white scale-110" : "")}
                    style={{ backgroundColor: `var(--section-tint-${c})` }}
                  />
                ))}
                <button type="button" aria-label="Clear color" onClick={() => useSongStore.getState().setSectionColor(active.id, null)} className="h-7 w-7 inline-flex items-center justify-center rounded-md border border-white/30 text-white/80">
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2">
                <button type="button" aria-label="Move section up" disabled={activeIndex <= 0} onClick={() => useSongStore.getState().moveSection(active.id, -1)} className="btn-sculpt-cream inline-flex h-9 items-center gap-1 rounded-lg px-3 type-label font-semibold disabled:opacity-40">
                  <ArrowUp className="h-4 w-4" />Up
                </button>
                <button type="button" aria-label="Move section down" disabled={activeIndex >= sections.length - 1} onClick={() => useSongStore.getState().moveSection(active.id, 1)} className="btn-sculpt-cream inline-flex h-9 items-center gap-1 rounded-lg px-3 type-label font-semibold disabled:opacity-40">
                  <ArrowDown className="h-4 w-4" />Down
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const id = useSongStore.getState().duplicateSection(active.id);
                    if (id) useUIStore.getState().setActiveSectionId(id);
                  }}
                  className="btn-sculpt-cream inline-flex h-9 items-center gap-1 rounded-lg px-3 type-label font-semibold"
                >
                  <Copy className="h-4 w-4" />Duplicate
                </button>
                {inLyrics && (
                <button
                  type="button"
                  disabled={splitIndex <= 0}
                  onClick={() => {
                    const id = useSongStore.getState().splitSection(active.id, activeLineId!);
                    if (id) useUIStore.getState().setActiveSectionId(id);
                  }}
                  className="btn-sculpt-cream inline-flex h-9 items-center gap-1 rounded-lg px-3 type-label font-semibold disabled:opacity-40"
                  title="Start a new section at the line you're on"
                >
                  <SplitSquareVertical className="h-4 w-4" />Split here
                </button>
                )}
                {inChords && (
                  <button
                    type="button"
                    aria-pressed={layerSplitTool}
                    onClick={() => { useUIStore.getState().setLayerSplitTool(!layerSplitTool); setEditOpen(false); }}
                    className={"inline-flex h-9 items-center gap-1 rounded-lg px-3 type-label font-semibold " + (layerSplitTool ? "btn-sculpt-amber" : "btn-sculpt-cream")}
                    title="Tap a sound-layer clip at a bar line to cut it in two"
                  >
                    <Scissors className="h-4 w-4" />Split clips
                  </button>
                )}
                {inChords && (
                  <LayerFillMenu
                    sectionId={active.id}
                    trigger={
                      <button type="button" className="btn-sculpt-cream inline-flex h-9 items-center gap-1 rounded-lg px-3 type-label font-semibold">
                        <Layers className="h-4 w-4" />Section layers
                      </button>
                    }
                  />
                )}
                {inChords && (
                  <button
                    type="button"
                    disabled={!focusedBlockDelete}
                    onClick={() => { focusedBlockDelete?.(); setEditOpen(false); }}
                    title={focusedBlockDelete ? "Delete the selected line and its lyric line" : "Tap a line first"}
                    className="inline-flex h-9 items-center gap-1 rounded-lg bg-destructive px-3 type-label font-semibold text-[var(--destructive-foreground)] disabled:opacity-40"
                  >
                    <Trash2 className="h-4 w-4" />Delete line
                  </button>
                )}
                <button
                  type="button"
                  disabled={sections.length <= 1}
                  onClick={() => {
                    if (!confirmDelete) { setConfirmDelete(true); return; }
                    setConfirmDelete(false);
                    setEditOpen(false);
                    useSongStore.getState().removeSection(active.id);
                    useUIStore.getState().setActiveSectionId(null);
                  }}
                  className="inline-flex h-9 items-center gap-1 rounded-lg bg-destructive px-3 type-label font-semibold text-[var(--destructive-foreground)] disabled:opacity-40"
                >
                  <Trash2 className="h-4 w-4" />{confirmDelete ? "Tap again" : "Delete"}
                </button>
              </div>
            </div>
          </div>
        )}
        {addSectionOpen && (
          <div
            className="animate-in slide-in-from-bottom-2 duration-200 md:absolute md:bottom-full md:left-1/2 md:-translate-x-1/2 md:mb-3 md:rounded-2xl md:border md:border-border/60 md:shadow-lg"
            style={{ background: "var(--cocoa-deep)" }}
          >
            <div className="w-full px-4 pt-4 pb-3 md:max-w-md md:py-3">
              <div className="flex flex-wrap items-center justify-center gap-2">
                {SECTION_TYPES.map((t) => (
                  <button
                    key={t}
                    onClick={() => addSectionAndFocus(t)}
                    className="btn-sculpt-amber inline-flex items-center gap-1.5 rounded-lg px-3 h-9 type-label font-semibold capitalize"
                  >
                    <Plus className="h-3.5 w-3.5" />{t === "pre-chorus" ? "Pre-Chorus" : t}
                  </button>
                ))}
                <button
                  onClick={() => addSectionAndFocus("custom")}
                  className="btn-sculpt-amber inline-flex items-center gap-1.5 rounded-lg px-3 h-9 type-label font-semibold"
                >
                  <Plus className="h-3.5 w-3.5" />Custom…
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Connected button group — no bar backdrop; the segments themselves
            (each with a solid fill) are the only visible surface. Flush with
            the bottom edge (respecting the safe-area padding on the outer
            fixed container above) rather than floating a gap above it. */}
        <div className="relative flex items-center justify-center pt-3">
          {/* Level indicator during recording */}
          {recording && (
            <div
              className="absolute top-1.5 left-1/2 -translate-x-1/2 z-[1] h-1 w-14 overflow-hidden rounded-full"
              style={{ background: "rgba(255,255,255,0.2)" }}
            >
              <div
                className="h-full rounded-full"
                style={{
                  width: `${Math.round(level * 100)}%`,
                  background: "var(--destructive)",
                  transition: "width 80ms linear",
                }}
              />
            </div>
          )}

          {/* Material 3 connected button group: one unified elevation, flush
              segments with hairline dividers, only outer corners rounded. */}
          <div
            className="relative flex w-full items-stretch overflow-hidden rounded-2xl"
            style={{ boxShadow: "var(--shadow-card)" }}
          >
            {/* Record — always visible; disabled while a track is recording */}
            <button
              ref={recordButtonRef}
              type="button"
              onClick={toggle}
              disabled={pending || starting || (trackIsRecording && !recording)}
              className={
                "flex h-11 flex-1 items-center justify-center gap-1 whitespace-nowrap px-1 type-label font-bold text-[var(--destructive-foreground)] transition-[filter,transform] active:translate-y-px active:brightness-95" +
                (recording ? " animate-rec-pulse" : "") +
                ((pending || (trackIsRecording && !recording)) ? " opacity-50" : "")
              }
              style={{ background: "var(--destructive)" }}
              aria-label={recording ? "Stop recording" : "Record voice"}
            >
              <span
                className="bg-white transition-all"
                style={{ width: 10, height: 10, borderRadius: recording ? 2 : 5 }}
              />
              {pending ? "Saving…" : starting ? "Starting…" : recording ? `Stop · ${fmtElapsed(elapsed)}` : "Record Voice"}
            </button>

            {canEdit && sections.length > 0 && (
              <button
                type="button"
                onMouseDown={keepFocus}
                onClick={() => { setConfirmDelete(false); setAddSectionOpen(false); setEditOpen((o) => !o); }}
                disabled={!active}
                className="flex h-12 flex-1 items-center justify-center gap-1 whitespace-nowrap border-l border-black/15 px-1 type-label font-bold text-[var(--cocoa-foreground)] transition-[filter,transform] active:translate-y-px active:brightness-95 disabled:opacity-50"
                style={{ background: "var(--cocoa)" }}
                aria-expanded={editOpen}
                aria-label="Edit section"
              >
                <Pencil className="h-3.5 w-3.5" />
                Edit
              </button>
            )}
            {!inChords && (
            <button
              type="button"
              onMouseDown={keepFocus}
              onClick={() => { setEditOpen(false); setAddSectionOpen((o) => !o); }}
              className="flex h-12 flex-1 items-center justify-center gap-1 whitespace-nowrap border-l border-black/15 px-1 type-label font-bold text-[var(--cocoa-foreground)] transition-[filter,transform] active:translate-y-px active:brightness-95"
              style={{ background: "var(--cocoa)" }}
              aria-expanded={addSectionOpen}
              aria-label="Add section"
            >
              <Plus className="h-3.5 w-3.5" />
              Add
            </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
