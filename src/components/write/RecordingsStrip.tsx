import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { nanoid } from "nanoid";
import { toast } from "sonner";
import { Draggable, Droppable, type DraggableProvided } from "@hello-pangea/dnd";
import { Play, Pause, Star, Trash2, Save, Sparkles, MoreVertical, Pencil, RefreshCw, ListMusic, Upload, X, Mic, ChevronDown, Repeat, Plus, GripVertical } from "lucide-react";
import { useTakesStore, MAX_BEST_TAKES, type Take } from "@/store/takes";
import { useTranscriptionStore, type TranscribedChord } from "@/store/transcription";
import { useSongStore, withHistoryGroup, getSectionDisplayName, CHORD_ROW_SLOTS } from "@/store/song";
import { chordSlotWidth } from "@/lib/music/chordLayout";
import { getAudioBlob, deleteAudioBlob, putAudioBlob } from "@/lib/audio/blob-store";
import { getAudioContext } from "@/lib/audio/context";
import { transcribeBlob } from "@/lib/music/transcribe";
import { getChordColorClasses } from "@/lib/music/chordColor";
import type { ChordSymbol } from "@/lib/music/chords";
import { Waveform } from "@/components/common/Waveform";
import { ConfirmDeleteDialog } from "@/components/common/ConfirmDeleteDialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

const FLAT_KEYS = ["F", "Bb", "Eb", "Ab", "Db", "Gb"];
const LOW_CONFIDENCE = 0.8;

export function RecordingsStrip() {
  const takes = useTakesStore((s) => s.takes);
  const toggleBest = useTakesStore((s) => s.toggleBest);
  const removeTake = useTakesStore((s) => s.removeTake);
  const renameTake = useTakesStore((s) => s.renameTake);
  const addTake = useTakesStore((s) => s.addTake);

  const status = useTranscriptionStore((s) => s.status);
  const chordsByTake = useTranscriptionStore((s) => s.chords);
  const setStatus = useTranscriptionStore((s) => s.setStatus);
  const setChords = useTranscriptionStore((s) => s.setChords);
  const clearTake = useTranscriptionStore((s) => s.clearTake);

  const [playingId, setPlayingId] = useState<string | null>(null);
  const [loopingIds, setLoopingIds] = useState<Set<string>>(() => new Set());
  const [currentTime, setCurrentTime] = useState(0);
  const [collapsed, setCollapsed] = useState(false);
  const [backupHintDismissed, setBackupHintDismissed] = useState(() => {
    try {
      return localStorage.getItem("vv:backup-hint-dismissed") === "1";
    } catch {
      return false;
    }
  });
  const dismissBackupHint = () => {
    setBackupHintDismissed(true);
    try {
      localStorage.setItem("vv:backup-hint-dismissed", "1");
    } catch { /* ignore */ }
  };
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const blobUrlRef = useRef<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const activeTakeIdRef = useRef<string | null>(null);

  const stopAudio = () => {
    audioRef.current?.pause();
    audioRef.current = null;
    if (blobUrlRef.current) {
      URL.revokeObjectURL(blobUrlRef.current);
      blobUrlRef.current = null;
    }
  };

  useEffect(() => () => stopAudio(), []);

  const startPlayback = async (take: Take, atSec = 0) => {
    activeTakeIdRef.current = take.id;
    stopAudio();
    if (!take.blobId) {
      activeTakeIdRef.current = null;
      return;
    }
    const blob = await getAudioBlob(take.blobId);
    if (activeTakeIdRef.current !== take.id) return; // superseded by a newer play/seek
    if (!blob) {
      activeTakeIdRef.current = null;
      return;
    }
    const url = URL.createObjectURL(blob);
    blobUrlRef.current = url;
    const audio = new Audio(url);
    audio.loop = loopingIds.has(take.id);
    audio.currentTime = atSec;
    audioRef.current = audio;
    audio.ontimeupdate = () => setCurrentTime(audio.currentTime);
    audio.onended = () => {
      URL.revokeObjectURL(url);
      blobUrlRef.current = null;
      audioRef.current = null;
      activeTakeIdRef.current = null;
      setPlayingId(null);
      setCurrentTime(0);
    };
    setPlayingId(take.id);
    setCurrentTime(atSec);
    audio.play().catch(() => {
      activeTakeIdRef.current = null;
      setPlayingId(null);
      setCurrentTime(0);
    });
  };

  const handlePlay = (take: Take) => {
    if (playingId === take.id) {
      stopAudio();
      activeTakeIdRef.current = null;
      setPlayingId(null);
      setCurrentTime(0);
      return;
    }
    void startPlayback(take, 0);
  };

  const handleSeek = (take: Take, sec: number) => {
    if (activeTakeIdRef.current === take.id) {
      if (audioRef.current) {
        audioRef.current.currentTime = sec;
        setCurrentTime(sec);
      }
      return;
    }
    void startPlayback(take, sec);
  };

  // Loop a take to jam along with it.
  const toggleLoop = (take: Take) => {
    const next = new Set(loopingIds);
    if (next.has(take.id)) next.delete(take.id);
    else next.add(take.id);
    setLoopingIds(next);
    if (activeTakeIdRef.current === take.id && audioRef.current) audioRef.current.loop = next.has(take.id);
  };

  // Detected chords become the song's progression: on the first section without
  // chords (or a new verse), each held for as many beats as it was played.
  const addDetectedToSong = (chords: TranscribedChord[]) => {
    const beatSec = 60 / useSongStore.getState().meta.bpm;
    let sectionId = "";
    withHistoryGroup(() => {
      const song = useSongStore.getState();
      sectionId = song.sections.find((sec) => sec.chords.length === 0)?.id ?? song.addSection("verse");
      const lineId = useSongStore.getState().sections.find((sec) => sec.id === sectionId)!.lines[0].id;
      let slot = 0;
      for (const d of chords) {
        const placed = useSongStore.getState().placeChordInSlot(sectionId, lineId, slot, d.chord);
        if (!placed) break;
        slot = Math.min(CHORD_ROW_SLOTS - 1, placed.slotIndex + chordSlotWidth(d.chord.display) + 1);
        const pp = useSongStore.getState().sections.find((sec) => sec.id === sectionId)?.chords.find((c) => c.id === placed.id)?.progressionPlacement;
        if (pp) useSongStore.getState().setPatternChordLength(pp.patternId, placed.id, Math.max(1, Math.round((d.endSec - d.startSec) / beatSec)));
      }
    });
    const sections = useSongStore.getState().sections;
    toast.success(`Added ${chords.length} chords to ${getSectionDisplayName(sections, sectionId)}`, {
      action: { label: "Undo", onClick: () => { useSongStore.getState().undo(); } },
    });
  };

  const handleDelete = (take: Take) => {
    if (playingId === take.id) {
      stopAudio();
      activeTakeIdRef.current = null;
      setPlayingId(null);
      setCurrentTime(0);
    }
    removeTake(take.id);
    clearTake(take.id);
    if (take.blobId) deleteAudioBlob(take.blobId);
  };

  const runTranscription = async (takeId: string, blob: Blob) => {
    setStatus(takeId, "transcribing");
    try {
      const meta = useSongStore.getState().meta;
      const useFlat = meta.keyRoot.includes("b") || FLAT_KEYS.includes(meta.keyRoot);
      const result = await transcribeBlob(blob, useFlat);
      setChords(
        takeId,
        result.map((d) => ({ id: nanoid(), chord: d.chord, startSec: d.startSec, endSec: d.endSec, confidence: d.confidence })),
      );
      setStatus(takeId, "done");
      if (result.length === 0) toast("No chords detected — try a cleaner recording.");
    } catch {
      setStatus(takeId, "idle");
      toast.error("Couldn't transcribe that recording.");
    }
  };

  const handleTranscribe = async (take: Take) => {
    if (!take.blobId) return;
    const blob = await getAudioBlob(take.blobId);
    if (!blob) {
      toast.error("That recording's audio is no longer available.");
      return;
    }
    void runTranscription(take.id, blob);
  };

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const blobId = nanoid();
      await putAudioBlob(blobId, file);
      let durationSec = 0;
      try {
        const buf = await getAudioContext().decodeAudioData(await file.arrayBuffer());
        durationSec = buf.duration;
      } catch {
        toast.error("Couldn't read that audio. Try a WAV, MP3, or M4A file.");
        await deleteAudioBlob(blobId);
        return;
      }
      const name = file.name.replace(/\.[^.]+$/, "") || "Imported";
      addTake({ name, blobId, durationSec, mime: file.type || "audio/*" });
      toast.success("Imported — use Convert to Chords to detect its chords.");
    } catch {
      toast.error("Couldn't import that audio file.");
    }
  };

  const bestCount = takes.filter((t) => t.best).length;
  const atMax = bestCount >= MAX_BEST_TAKES;

  return (
    <div className="mb-3">
      <div
        className="flex items-center gap-2 px-3 h-12 rounded-xl bg-[#b2b0a4] select-none"
        style={{ color: "oklch(0.3267 0.027 60.1)" }}
      >
        <button
          type="button"
          onClick={() => setCollapsed((c) => !c)}
          aria-expanded={!collapsed}
          aria-label={collapsed ? "Expand recordings" : "Collapse recordings"}
          title={collapsed ? "Expand recordings" : "Collapse recordings"}
          className="inline-flex min-w-0 items-center gap-2 rounded-[var(--pill-radius,8px)]"
          style={{
            padding: "5px 12px",
            background: "transparent",
            color: "inherit",
            fontFamily: "'Nunito', system-ui, sans-serif",
            fontWeight: 700,
            fontSize: "var(--type-label)",
            letterSpacing: "0.06em",
            textTransform: "uppercase",
          }}
        >
          <Mic className="h-3.5 w-3.5 shrink-0" />
          <span className="min-w-0 truncate">Recordings</span>
          <ChevronDown className={cn("h-3.5 w-3.5 shrink-0 transition-transform", collapsed && "-rotate-90")} />
        </button>
        {takes.length > 0 && (
          <span
            className="ml-auto inline-flex shrink-0 items-center gap-1 text-[11px] font-bold"
            style={{ color: atMax ? "var(--primary-strong)" : "inherit" }}
          >
            <Star className="h-3 w-3 fill-[var(--star,#e8a838)] text-[var(--star,#e8a838)]" />
            {bestCount} of {MAX_BEST_TAKES} best takes
          </span>
        )}
      </div>

      {!collapsed && (
      <>
      <div className="flex items-center gap-2 px-4 pt-2 pb-2">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              disabled={takes.length === 0}
              title="Record a melody or play some chords on a piano or guitar (or Import an audio file), then convert a recording to chords right here on your device."
              className="btn-sculpt-amber inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold disabled:opacity-40"
            >
              <Sparkles className="h-3 w-3" />
              Convert to Chords
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-56">
            {takes.map((take) => (
              <DropdownMenuItem
                key={take.id}
                disabled={(status[take.id] ?? "idle") === "transcribing" || !take.blobId}
                onClick={() => void handleTranscribe(take)}
              >
                <Sparkles className="h-4 w-4" />
                <span className="truncate">{take.name}</span>
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="btn-sculpt-cream inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold"
        >
          <Upload className="h-3 w-3" style={{ color: "var(--primary-strong)" }} />
          Import
        </button>
      </div>

      <input ref={fileInputRef} type="file" accept="audio/*" className="hidden" onChange={handleImport} />

      {takes.length > 0 && !backupHintDismissed && (
        <div className="mx-4 mb-2 flex items-center gap-1.5 rounded-lg px-2.5 py-1.5" style={{ background: "color-mix(in oklch, var(--primary) 8%, transparent)", border: "1px solid color-mix(in oklch, var(--primary) 20%, transparent)" }}>
          <Save className="h-3 w-3 shrink-0" style={{ color: "var(--primary-strong)" }} />
          <p className="text-[10.5px] leading-snug" style={{ color: "var(--ink-soft)" }}>
            Recordings are saved on this device — use{" "}
            <span className="font-bold" style={{ color: "var(--ink)" }}>Menu → Save</span>{" "}
            to back them up or move to another device.
          </p>
          <button
            type="button"
            onClick={dismissBackupHint}
            aria-label="Dismiss backup reminder"
            className="ml-auto shrink-0 rounded p-0.5 text-ink-soft transition-colors hover:text-ink"
          >
            <X className="h-3 w-3" />
          </button>
        </div>
      )}

      {takes.length > 0 ? (
        <Droppable
          droppableId="takes-strip"
          type="take"
          direction="horizontal"
          isDropDisabled
          renderClone={(provided, _snapshot, rubric) => {
            const take = takes[rubric.source.index];
            return createPortal(
              <div
                ref={provided.innerRef}
                {...provided.draggableProps}
                {...provided.dragHandleProps}
                className="flex items-center gap-2 rounded-lg border border-border bg-card py-1.5 pl-2 pr-2.5"
                style={{ boxShadow: "var(--shadow-sculpt-amber)", opacity: 0.9, ...provided.draggableProps.style }}
              >
                <GripVertical className="h-3.5 w-3.5 text-ink-soft" />
                <span className="whitespace-nowrap text-xs font-bold text-ink">{take.name}</span>
                <Waveform width={44} height={14} seed={take.seed} color="var(--primary)" />
                <span className="font-mono-chord text-[9px] text-ink-soft">{take.duration}</span>
              </div>,
              document.body,
            );
          }}
        >
          {(dropProvided) => (
            <div
              ref={dropProvided.innerRef}
              {...dropProvided.droppableProps}
              className="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-2 px-4 pb-2"
            >
              {takes.map((take, i) => {
                const st = status[take.id] ?? "idle";
                const detected = chordsByTake[take.id] ?? [];
                return (
                  <Draggable key={take.id} draggableId={`take:${take.id}`} index={i}>
                    {(dragProvided) => (
                      <TakeCard
                        take={take}
                        dragProvided={dragProvided}
                        playing={playingId === take.id}
                        currentTime={playingId === take.id ? currentTime : 0}
                        transcribing={st === "transcribing"}
                        onPlay={() => handlePlay(take)}
                        onSeek={(sec) => handleSeek(take, sec)}
                        onStar={() => toggleBest(take.id)}
                        onDelete={() => handleDelete(take)}
                        onTranscribe={() => void handleTranscribe(take)}
                        onRename={(name) => renameTake(take.id, name)}
                        starDisabled={atMax && !take.best}
                        looping={loopingIds.has(take.id)}
                        onToggleLoop={() => toggleLoop(take)}
                      >
                        {st === "done" && detected.length > 0 && (
                          <DetectedChordsStrip takeId={take.id} chords={detected} onAddToSong={() => addDetectedToSong(detected)} />
                        )}
                      </TakeCard>
                    )}
                  </Draggable>
                );
              })}
              {dropProvided.placeholder}
            </div>
          )}
        </Droppable>
      ) : (
        <div className="mx-4 mb-2 rounded-lg border border-dashed border-border/60 bg-[var(--paper-card)]/40 flex flex-col items-center justify-center gap-3 py-5 px-4 text-center">
          <p className="text-sm text-muted-foreground leading-relaxed">
            To record a take, press the{" "}
            <span
              className="btn-sculpt-destructive inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold pointer-events-none select-none"
              aria-hidden="true"
            >
              <span className="rounded-full bg-white" style={{ width: 8, height: 8, flexShrink: 0 }} />
              Record
            </span>{" "}
            button below!
          </p>
        </div>
      )}
      </>
      )}
    </div>
  );
}

function TakeCard({
  take,
  dragProvided,
  children,
  playing,
  currentTime,
  transcribing,
  onPlay,
  onSeek,
  onStar,
  onDelete,
  onTranscribe,
  onRename,
  starDisabled,
  looping,
  onToggleLoop,
}: {
  take: Take;
  dragProvided: DraggableProvided;
  children?: React.ReactNode;
  playing: boolean;
  currentTime: number;
  transcribing: boolean;
  onPlay: () => void;
  onSeek: (sec: number) => void;
  onStar: () => void;
  onDelete: () => void;
  onTranscribe: () => void;
  onRename: (name: string) => void;
  starDisabled: boolean;
  looping: boolean;
  onToggleLoop: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(take.name);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const waveformRef = useRef<HTMLDivElement>(null);
  const scrubbing = useRef(false);

  const commit = () => {
    onRename(draft);
    setEditing(false);
  };

  const seekFromClientX = (clientX: number) => {
    const el = waveformRef.current;
    if (!el || take.durationSec <= 0) return;
    const rect = el.getBoundingClientRect();
    const frac = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
    onSeek(frac * take.durationSec);
  };

  const handleWaveformPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    scrubbing.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    seekFromClientX(e.clientX);
  };
  const handleWaveformPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!scrubbing.current) return;
    seekFromClientX(e.clientX);
  };
  const handleWaveformPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    scrubbing.current = false;
    e.currentTarget.releasePointerCapture(e.pointerId);
  };

  return (
    <div
      ref={dragProvided.innerRef}
      {...dragProvided.draggableProps}
      className="flex w-full flex-col gap-2 rounded-xl border border-border bg-card p-2.5"
      style={{ boxShadow: "var(--shadow-card)", ...dragProvided.draggableProps.style }}
    >
      <div className="flex items-start justify-between gap-1">
        <div className="flex min-w-0 flex-1 items-start gap-1">
          <span
            {...dragProvided.dragHandleProps}
            aria-label="Drag into a track"
            title="Drag into a track"
            className="mt-0.5 shrink-0 cursor-grab touch-none text-ink-soft"
          >
            <GripVertical className="h-4 w-4" />
          </span>
          <div className="min-w-0 flex-1">
            {editing ? (
              <input
                autoFocus
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onBlur={commit}
                onKeyDown={(e) => {
                  if (e.key === "Enter") commit();
                  if (e.key === "Escape") { setDraft(take.name); setEditing(false); }
                }}
                className="w-full rounded px-1 py-0.5 text-[13px] font-bold text-ink outline-none"
                style={{ background: "var(--paper-shade)" }}
                aria-label="Rename take"
              />
            ) : (
              <div className="flex items-center gap-1">
                <span className="min-w-0 truncate text-[13px] font-bold text-ink">{take.name}</span>
                <button
                  type="button"
                  onClick={onStar}
                  disabled={starDisabled}
                  aria-label={take.best ? "Unstar take" : "Mark as best take"}
                  className="shrink-0 p-0.5 disabled:opacity-30"
                >
                  <Star
                    className="h-[15px] w-[15px]"
                    style={take.best ? { fill: "var(--star,#e8a838)", color: "var(--star,#e8a838)" } : { color: "var(--ink-soft)" }}
                  />
                </button>
              </div>
            )}
            <div className="mt-0.5 font-mono-chord text-[9.5px] text-ink-soft">{take.date}</div>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-0.5">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button type="button" aria-label="Take options" className="p-0.5 text-ink-soft transition-colors hover:text-ink">
                <MoreVertical className="h-[16px] w-[16px]" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuItem onClick={() => { setDraft(take.name); setEditing(true); }}>
                <Pencil className="h-4 w-4" /> Rename
              </DropdownMenuItem>
              <DropdownMenuItem onClick={onTranscribe} disabled={transcribing || !take.blobId}>
                <Sparkles className="h-4 w-4" /> Convert to Chords
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem className="text-destructive focus:text-destructive" onClick={() => setConfirmDelete(true)}>
                <Trash2 className="h-4 w-4" /> Delete
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onPlay}
          aria-label={playing ? "Pause take" : "Play take"}
          className="flex h-[26px] w-[26px] shrink-0 items-center justify-center rounded-full"
          style={{ background: "var(--primary)", boxShadow: "var(--shadow-sculpt-amber-rest)" }}
        >
          {playing ? (
            <Pause className="h-2.5 w-2.5 fill-white text-white" />
          ) : (
            <Play className="h-2.5 w-2.5 fill-white text-white" />
          )}
        </button>
        <div
          ref={waveformRef}
          className="flex-1 min-w-0 touch-none cursor-pointer"
          onPointerDown={handleWaveformPointerDown}
          onPointerMove={handleWaveformPointerMove}
          onPointerUp={handleWaveformPointerUp}
          onPointerCancel={handleWaveformPointerUp}
        >
          <Waveform
            width={96}
            height={18}
            seed={take.seed}
            color="var(--primary)"
            stretch
            progress={playing && take.durationSec > 0 ? currentTime / take.durationSec : undefined}
          />
        </div>
        <span className="shrink-0 font-mono-chord text-[9.5px] text-ink-soft">{take.duration}</span>
        <button
          type="button"
          onClick={onToggleLoop}
          aria-pressed={looping}
          aria-label="Loop take"
          title="Loop take"
          className={cn(
            "flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-md transition-colors",
            looping ? "text-[var(--primary-foreground)]" : "text-ink-soft hover:text-ink",
          )}
          style={looping ? { background: "var(--primary-strong)" } : undefined}
        >
          <Repeat className="h-3 w-3" />
        </button>
      </div>

      {transcribing && (
        <div className="flex items-center justify-center gap-1.5 pt-0.5">
          <RefreshCw className="h-3 w-3 animate-spin" style={{ color: "var(--primary-strong)" }} />
          <span className="font-mono-chord text-[9.5px]" style={{ color: "var(--ink-soft)" }}>
            Transcribing chords…
          </span>
        </div>
      )}

      {children}

      <ConfirmDeleteDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title="Delete this take?"
        description={`"${take.name}" and its audio will be permanently deleted. This can't be undone.`}
        confirmLabel="Delete take"
        onConfirm={() => {
          setConfirmDelete(false);
          onDelete();
        }}
      />
    </div>
  );
}

function DetectedChordsStrip({ takeId, chords, onAddToSong }: { takeId: string; chords: TranscribedChord[]; onAddToSong: () => void }) {
  return (
    <div className="w-full">
      <div className="mb-0.5 flex items-center gap-1 px-0.5">
        <ListMusic className="h-3 w-3 shrink-0" style={{ color: "var(--primary-strong)" }} />
        <span className="min-w-0 truncate font-mono-chord text-[9px] font-semibold uppercase tracking-wide text-ink-soft">
          Detected
        </span>
        <button
          type="button"
          onClick={onAddToSong}
          className="btn-sculpt-amber ml-auto inline-flex shrink-0 items-center gap-0.5 rounded-md px-1.5 py-0.5 text-[10px] font-bold"
        >
          <Plus className="h-3 w-3" /> Add to song
        </button>
      </div>
      <Droppable
        droppableId={`detected:${takeId}`}
        type="chord"
        direction="horizontal"
        isDropDisabled
        renderClone={(provided, _snapshot, rubric) => {
          const c = chords[rubric.source.index];
          return createPortal(<DetectedChip provided={provided} chord={c.chord} dragging />, document.body);
        }}
      >
        {(dropProvided) => (
          <div
            ref={dropProvided.innerRef}
            {...dropProvided.droppableProps}
            className="hide-scroll flex gap-1 overflow-x-auto rounded-lg p-1.5"
            style={{ background: "var(--paper-shade)" }}
            title="Drag a chord onto a lyric line"
          >
            {chords.map((c, i) => (
              <Draggable key={c.id} draggableId={`detected:${c.id}`} index={i}>
                {(dragProvided, dragSnapshot) => (
                  <DetectedChip
                    provided={dragProvided}
                    chord={c.chord}
                    dragging={dragSnapshot.isDragging}
                    low={c.confidence < LOW_CONFIDENCE}
                  />
                )}
              </Draggable>
            ))}
            {dropProvided.placeholder}
          </div>
        )}
      </Droppable>
    </div>
  );
}

function DetectedChip({ provided, chord, dragging, low }: {
  provided: DraggableProvided;
  chord: ChordSymbol;
  dragging?: boolean;
  low?: boolean;
}) {
  const colors = getChordColorClasses(chord);
  return (
    <div
      ref={provided.innerRef}
      {...provided.draggableProps}
      {...provided.dragHandleProps}
      className={cn(
        colors.className,
        "noise-texture-chip shrink-0 cursor-grab select-none rounded-md px-2 py-1 font-mono-chord text-[13px] font-semibold",
        dragging && "shadow-lg",
        low && "opacity-70",
      )}
      style={{ ...colors.style, ...provided.draggableProps.style }}
      title={low ? "Low confidence — double-check this chord" : undefined}
    >
      {chord.display}
    </div>
  );
}
