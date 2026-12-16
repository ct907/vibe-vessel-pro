import { TimeSigPicker } from "@/components/song/TimeSigPicker";
import { useEffect, useRef, useState } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { useIsMobile } from "@/hooks/use-mobile";
import { useVisualViewportBox } from "@/hooks/use-visual-viewport";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Slider } from "@/components/ui/slider";
import { Brush, Check, ChevronDown, ChevronsDownUp, ChevronsUpDown, Volume2 } from "lucide-react";
import { useSongStore } from "@/store/song";
import { useMetronomeStore } from "@/store/metronome";
import { previewClick } from "@/lib/audio/metronome";
import { usePlaybackStore } from "@/store/playback";
import { ALL_ROOTS, MODE_LABEL, rootToPc, type Mode } from "@/lib/music/chords";
import { playNotes } from "@/lib/music/audio";
import { useOnboardingStore } from "@/store/onboarding";
import { AnchoredCoachMark } from "@/components/onboarding/OnboardingCoachMark";


const fmtOffset = (n: number) => (n > 0 ? `+${n}` : `${n}`);

export function SongAttributesMenu({ activeTab }: { activeTab: "lyrics" | "chords" | "progressions" | "recordings" | "voicekey" }) {
  const meta = useSongStore((s) => s.meta);
  const sections = useSongStore((s) => s.sections);
  const setAllSectionsCollapsed = useSongStore((s) => s.setAllSectionsCollapsed);
  const formatChordsInSong = useSongStore((s) => s.formatChordsInSong);
  const allCollapsed = sections.length > 0 && sections.every((s) => s.collapsed);
  const canFormat = sections.some((s) => s.lines.some((l) => l.chords.length > 0));
  const canCollapse = activeTab === "lyrics" || activeTab === "progressions";
  const setKey = useSongStore((s) => s.setKey);
  const setBpm = useSongStore((s) => s.setBpm);
  const transposeSong = useSongStore((s) => s.transposeSong);
  const metronome = useMetronomeStore();
  const isPlaying = usePlaybackStore((s) => s.isPlaying);
  const onboarding = useOnboardingStore();
  const [bpmDraft, setBpmDraft] = useState(String(meta.bpm));
  const [transposeOffset, setTransposeOffset] = useState(0);
  const [open, setOpen] = useState(false);
  const isMobile = useIsMobile();
  const viewport = useVisualViewportBox();
  const [tapBpm, setTapBpm] = useState<number | null>(null);
  const tapTimesRef = useRef<number[]>([]);
  const tapResetRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const attrBtnRef = useRef<HTMLDivElement>(null);
  const [panelBox, setPanelBox] = useState<{ width: number; offset: number } | null>(null);
  const handleOpenChange = (o: boolean) => {
    if (o) {
      const col = document.querySelector("[data-section-column]")?.getBoundingClientRect();
      const trig = attrBtnRef.current?.getBoundingClientRect();
      setPanelBox(col && trig ? { width: col.width, offset: col.left - trig.left } : null);
    }
    setOpen(o);
  };

  const handleConfirm = () => {
    setOpen(false);
    if (onboarding.enabled && onboarding.globalPhase === 1) {
      onboarding.setGlobalPhase(2);
      onboarding.setCaptureStep(1);
    }
  };

  useEffect(() => { setBpmDraft(String(meta.bpm)); }, [meta.bpm]);
  useEffect(() => { if (!open) setTransposeOffset(0); }, [open]);

  const commitBpm = () => {
    const n = parseInt(bpmDraft, 10);
    if (Number.isNaN(n)) { setBpmDraft(String(meta.bpm)); return; }
    const clamped = Math.max(40, Math.min(220, n));
    setBpm(clamped);
    setBpmDraft(String(clamped));
  };

  const handleTap = () => {
    if (tapResetRef.current) clearTimeout(tapResetRef.current);
    const now = performance.now();
    const times = tapTimesRef.current;
    if (times.length > 0 && now - times[times.length - 1] > 3000) {
      tapTimesRef.current = [];
    }
    tapTimesRef.current.push(now);
    if (tapTimesRef.current.length > 8) tapTimesRef.current.shift();
    if (tapTimesRef.current.length >= 2) {
      const intervals: number[] = [];
      for (let i = 1; i < tapTimesRef.current.length; i++) {
        intervals.push(tapTimesRef.current[i] - tapTimesRef.current[i - 1]);
      }
      const avg = intervals.reduce((a, b) => a + b) / intervals.length;
      setTapBpm(Math.max(40, Math.min(220, Math.round(60000 / avg))));
    }
    tapResetRef.current = setTimeout(() => {
      tapTimesRef.current = [];
      setTapBpm(null);
    }, 3000);
  };

  const stepTranspose = (delta: -1 | 1) => {
    transposeSong(delta);
    setTransposeOffset((n) => n + delta);
  };

  const modeLabel = meta.keyMode === "maj" ? "Major" : "Minor";

  const settingsBody = (
    <>
        <div className="p-2 flex flex-col gap-3 md:grid md:grid-cols-2 md:gap-x-10 md:gap-y-4 md:items-start">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs uppercase tracking-wide text-muted-foreground">Key<span className="block normal-case tracking-normal text-[11px]">Moves all chords</span></span>
            <div className="flex items-center gap-1">
              <Select value={meta.keyRoot} onValueChange={(v) => setKey(v, meta.keyMode)}>
                <SelectTrigger className="h-9 w-auto min-w-0 px-2 gap-1 font-mono-chord">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {ALL_ROOTS.map((r) => (
                    <SelectItem key={r} value={r} className="font-mono-chord">{r}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select value={meta.keyMode} onValueChange={(v) => setKey(meta.keyRoot, v as Mode)}>
                <SelectTrigger className="h-9 w-[104px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(Object.keys(MODE_LABEL) as Mode[]).map((m) => (
                    <SelectItem key={m} value={m}>{MODE_LABEL[m]}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button
                variant="outline"
                size="icon"
                className="h-9 w-9 shrink-0"
                onClick={() => playNotes([48 + rootToPc(meta.keyRoot)], 1.5)}
                aria-label={`Play root note ${meta.keyRoot}`}
              >
                <Volume2 className="h-4 w-4" />
              </Button>
            </div>
          </div>

          <div className="flex flex-col gap-2 border-t border-border pt-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs uppercase tracking-wide text-muted-foreground">Metronome</span>
              <Switch
                checked={metronome.enabled}
                onCheckedChange={(b) => {
                  metronome.setEnabled(b);
                  if (b && !isPlaying) previewClick(metronome.volume);
                }}
                aria-label="Toggle metronome"
              />
            </div>
            {metronome.enabled && (
              <div className="flex items-center gap-2">
                <span className="text-[10px] uppercase tracking-wide text-muted-foreground">Vol</span>
                <Slider
                  value={[Math.round(metronome.volume * 100)]}
                  min={0}
                  max={100}
                  step={1}
                  onValueChange={(v) => metronome.setVolume((v[0] ?? 0) / 100)}
                  className="flex-1"
                />
                <span className="text-[10px] tabular-nums w-8 text-right text-muted-foreground">
                  {Math.round(metronome.volume * 100)}%
                </span>
              </div>
            )}
          </div>

          <div className="flex flex-col gap-1.5 border-t border-border pt-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs uppercase tracking-wide text-muted-foreground">BPM</span>
              <div className="flex items-center gap-1.5">
                <Input
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  value={bpmDraft}
                  onChange={(e) => setBpmDraft(e.target.value.replace(/[^\d]/g, ""))}
                  onBlur={commitBpm}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      commitBpm();
                      (e.target as HTMLInputElement).blur();
                    }
                  }}
                  className="h-9 w-16 px-2 text-center font-mono-chord"
                />
                <button
                  type="button"
                  onClick={handleTap}
                  className="inline-flex h-9 items-center justify-center rounded-md border border-border bg-background px-3 text-xs font-bold text-ink"
                  aria-label="Tap tempo"
                >
                  {tapBpm != null ? `${tapBpm}` : "Tap"}
                </button>
              </div>
            </div>
            {tapBpm != null && tapBpm !== meta.bpm && (
              <button
                type="button"
                onClick={() => {
                  setBpm(tapBpm);
                  setBpmDraft(String(tapBpm));
                  setTapBpm(null);
                  tapTimesRef.current = [];
                  if (tapResetRef.current) clearTimeout(tapResetRef.current);
                }}
                className="btn-sculpt-amber w-full rounded-lg h-8 text-xs font-bold"
              >
                Set {tapBpm} BPM
              </button>
            )}
          </div>

          <div className="flex items-center justify-between gap-2">
            <span className="text-xs uppercase tracking-wide text-muted-foreground">Time Signature</span>
            <TimeSigPicker />
          </div>

          <div className="flex items-center justify-between gap-2">
            <span className="text-xs uppercase tracking-wide text-muted-foreground">Transpose<span className="block normal-case tracking-normal text-[11px]">Moves all chords</span></span>
            <div className="flex items-center gap-1">
              <Button variant="outline" size="icon" className="h-9 w-9" onClick={() => stepTranspose(-1)} aria-label="Transpose down semitone">
                <span aria-hidden className="text-base leading-none">−</span>
              </Button>
              <span className="font-mono-chord text-xs px-1.5 tabular-nums whitespace-nowrap min-w-[2.5rem] text-center">
                {fmtOffset(transposeOffset)}
              </span>
              <Button variant="outline" size="icon" className="h-9 w-9" onClick={() => stepTranspose(1)} aria-label="Transpose up semitone">
                <span aria-hidden className="text-base leading-none">+</span>
              </Button>
            </div>
          </div>
        </div>

          <div className="flex flex-wrap gap-2 pt-2 border-t border-border">
            <Button variant="outline" size="sm" disabled={activeTab !== "lyrics" || !canFormat} onClick={() => formatChordsInSong()}>
              <Brush className="h-4 w-4" /> Format chords
            </Button>
            <Button variant="outline" size="sm" disabled={!canCollapse} onClick={() => setAllSectionsCollapsed(!allCollapsed)}>
              {allCollapsed ? <ChevronsUpDown className="h-4 w-4" /> : <ChevronsDownUp className="h-4 w-4" />}
              {allCollapsed ? "Expand all sections" : "Collapse all sections"}
            </Button>
          </div>
    </>
  );

  return (
    <>
    <div className="relative flex w-full min-w-0 justify-start" ref={attrBtnRef}>
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>
        <button
          type="button"
          className="flex w-full min-w-0 items-center justify-start gap-1 type-label font-normal text-[var(--ink-soft)] hover:text-[var(--ink)] transition-colors rounded-full px-3 py-0.5"
          style={{ background: "var(--paper-shade)" }}
          aria-label="Song attributes and settings"
        >
          <span className="truncate">{meta.keyRoot} {modeLabel} | {meta.beatsPerBar}/{meta.beatUnit} | {meta.bpm} bpm</span>
          <ChevronDown className="h-3 w-3 opacity-70" />
        </button>
      </PopoverTrigger>
      {!isMobile && (
      <PopoverContent
        align="start"
        alignOffset={panelBox?.offset ?? 0}
        className="max-w-none"
        style={{ width: panelBox?.width ?? "min(calc(100vw - 2rem), 1200px)" }}
      >
        <div className="text-sm font-semibold mb-1 px-1">Song settings</div>
        <div className="h-px bg-border mb-2" />
        {settingsBody}
          <div className="pt-2 border-t border-border">
            <button
              type="button"
              className="btn-sculpt-amber w-full rounded-lg h-9 text-sm font-semibold"
              onClick={handleConfirm}
            >
              Done
            </button>
          </div>
      </PopoverContent>
      )}
    </Popover>
    <DialogPrimitive.Root open={open && isMobile} onOpenChange={handleOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Content
          aria-describedby={undefined}
          className="fixed inset-x-0 z-50 flex flex-col bg-paper text-foreground outline-none"
          style={{ top: viewport.top, height: viewport.height }}
        >
          <div
            className="flex shrink-0 items-center justify-between gap-3 border-b border-border px-4 pb-3"
            style={{ paddingTop: "calc(env(safe-area-inset-top, 0px) + 0.75rem)" }}
          >
            <DialogPrimitive.Title className="text-lg font-semibold">Song settings</DialogPrimitive.Title>
            <button
              type="button"
              className="btn-sculpt-amber h-10 rounded-lg px-6 text-sm font-semibold"
              onClick={handleConfirm}
            >
              Done
            </button>
          </div>
          <div
            className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-2 pt-2"
            style={{ paddingBottom: "calc(env(safe-area-inset-bottom, 0px) + 1rem)" }}
          >
            {settingsBody}
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>

    {onboarding.enabled && onboarding.globalPhase === 1 && onboarding.dismissedKey !== "phase-1" && !open && (
      <AnchoredCoachMark
        anchorRef={attrBtnRef}
        gap={24}
        step="2/13"
        message="Set the scene — choose key and timing, then tap Done"
        arrowSide="top"
        onDismiss={() => onboarding.dismissCoachMark("phase-1")}
      />
    )}
    </div>
    </>
  );
}
