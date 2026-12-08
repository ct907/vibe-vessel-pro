import { useEffect, useMemo, useRef, useState } from "react";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { stepsPerBar } from "@/lib/music/grooves";
import { BASS_STEP_BEATS } from "@/lib/music/arrangement";
import { startBassSolo } from "@/lib/music/audio";
import { parseChord, pcToName, rootToPc } from "@/lib/music/chords";
import { useSongStore } from "@/store/song";
import type { BassSettings, BassStep } from "@/store/sound";
import { Play, RotateCcw, Square } from "lucide-react";
import { cn } from "@/lib/utils";

const LOW = -7;
const HIGH = 12;
const ROWS = Array.from({ length: HIGH - LOW + 1 }, (_, i) => HIGH - i);
/** Semitones from the root → Nashville number, with .5 for the notes between (b2 = 1.5, b3 = 2.5, #4 = 4.5 …). Below the root is negative: -6 is a minor third down. */
const UP = ["1", "1.5", "2", "2.5", "3", "4", "4.5", "5", "5.5", "6", "6.5", "7", "8"];
const degree = (n: number) => (n >= 0 ? UP[n] : `-${UP[n + 12]}`);
const NEW_VEL = 7;

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** Starting bar from the current preset, so editing begins from what you hear. */
function fromPreset(bass: BassSettings, perBar: number, stepBeats: number): BassStep[] {
  const out: BassStep[] = Array.from({ length: perBar }, () => ({ n: null, len: 1, vel: NEW_VEL }));
  if (bass.pattern === "hold") {
    out[0] = { n: 0, len: perBar, vel: 9 };
    return out;
  }
  const gap = clamp(Math.round(BASS_STEP_BEATS[bass.rate] / stepBeats), 1, perBar);
  for (let i = 0, k = 0; i < perBar; i += gap, k++) {
    const n = bass.pattern === "rootFifth" && k % 2 ? 7 : bass.pattern === "octave" && k % 2 ? 12 : 0;
    out[i] = { n, len: gap, vel: k === 0 ? 9 : NEW_VEL };
  }
  return out;
}

export function BassStepEditor({ bass, onChange, open, onOpenChange }: {
  bass: BassSettings;
  onChange: (patch: Partial<BassSettings>) => void;
  open: boolean;
  onOpenChange: (b: boolean) => void;
}) {
  const beatsPerBar = useSongStore((s) => s.meta.beatsPerBar);
  const beatUnit = useSongStore((s) => s.meta.beatUnit);
  const perBar = stepsPerBar(beatsPerBar, beatUnit);
  const perBeat = 16 / beatUnit;
  const [sel, setSel] = useState(0);
  const progression = useSongStore((s) => s.progression);
  const keyRoot = useSongStore((s) => s.meta.keyRoot);
  const roots = useMemo(() => {
    const seen = new Map<number, string>();
    for (const b of progression) for (const c of b.chords) if (!seen.has(rootToPc(c.chord.root))) seen.set(rootToPc(c.chord.root), c.chord.root);
    return seen.size ? [...seen.values()] : [keyRoot];
  }, [progression, keyRoot]);
  const [ctxRoot, setCtxRoot] = useState<string | null>(null);
  const root = ctxRoot && roots.includes(ctxRoot) ? ctxRoot : roots[0];
  const rootPc = rootToPc(root);
  const flat = root.includes("b") || root === "F";
  const nameOf = (n: number) => pcToName(rootPc + n, flat);
  const [playStep, setPlayStep] = useState(-1);
  const stopRef = useRef<(() => void) | null>(null);
  const bassRef = useRef(bass);
  bassRef.current = bass;
  const toggleSolo = async () => {
    if (stopRef.current) {
      stopRef.current();
      stopRef.current = null;
      return;
    }
    const chord = parseChord(root)!;
    stopRef.current = await startBassSolo(() => bassRef.current, chord, (beat) => setPlayStep(beat < 0 ? -1 : Math.floor(beat / (beatUnit / 16) + 1e-6)));
  };
  useEffect(() => {
    if (!open && stopRef.current) {
      stopRef.current();
      stopRef.current = null;
    }
  }, [open]);
  useEffect(() => () => stopRef.current?.(), []);
  const playing = playStep >= 0;
  const steps = bass.custom ?? fromPreset(bass, perBar, beatUnit / 16);
  const set = (i: number, patch: Partial<BassStep>) => {
    const next = steps.map((s, k) => (k === i ? { ...s, ...patch } : s));
    onChange({ custom: next });
  };
  const setNote = (i: number, n: number | null) => set(i, n == null ? { n: null } : { n: clamp(n, LOW, HIGH), vel: steps[i].n == null ? NEW_VEL : steps[i].vel });
  const covered = steps.map((_, i) => steps.findIndex((s, k) => s.n != null && k < i && i < k + s.len) >= 0);

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full sm:max-w-xl overflow-y-auto">
        <SheetHeader>
          <SheetTitle className="flex items-center gap-2">
            Bass line
            <Button size="icon" variant="outline" className="h-8 w-8" onClick={() => void toggleSolo()} aria-label={playing ? "Stop bass" : "Play bass on its own"}>
              {playing ? <Square className="h-4 w-4" /> : <Play className="h-4 w-4" />}
            </Button>
          </SheetTitle>
          <SheetDescription>
            One bar that repeats from every chord change. Note is semitones from the chord's root (0 = root, 7 = fifth, 12 = octave), shown as the note name and its Nashville number (.5 is a semitone between; a minus is below the root). Length is in steps; velocity is 1–9. Tap the roll or type in the sheet.
          </SheetDescription>
        </SheetHeader>

        {roots.length > 1 && (
          <div className="mt-3 flex flex-wrap items-center gap-1" role="radiogroup" aria-label="Show notes for chord">
            <span className="mr-1 text-xs text-muted-foreground">Notes for</span>
            {roots.map((r) => (
              <button
                key={r}
                type="button"
                role="radio"
                aria-checked={r === root}
                onClick={() => setCtxRoot(r)}
                className={cn("h-7 rounded-md border border-border px-2 text-xs font-mono-chord", r === root ? "ring-2 ring-primary bg-accent font-semibold" : "hover:bg-accent")}
              >
                {r}
              </button>
            ))}
          </div>
        )}

        <div className="relative mt-4 overflow-x-auto pb-2" aria-label="Piano roll">
          <div className="relative inline-grid gap-px rounded-md border border-border bg-border" style={{ gridTemplateColumns: `4rem repeat(${perBar}, 1.5rem)` }}>
            {playing && (
              <div
                aria-hidden
                className="pointer-events-none absolute inset-y-0 z-10 w-6 rounded-sm border-2 border-foreground bg-foreground/10"
                style={{ left: `calc(4rem + 1px + ${playStep} * (1.5rem + 1px))` }}
              />
            )}
            {ROWS.map((n) => (
              <div key={n} className="contents">
                <div className={cn("flex h-4 items-center justify-between gap-1 bg-paper-shade px-1 text-[9px] leading-none text-muted-foreground", n === 0 && "font-semibold text-primary")}>
                  <span>{nameOf(n)}</span>
                  <span className="tabular-nums">{degree(n)}</span>
                </div>
                {steps.map((s, i) => {
                  const on = s.n === n;
                  const tail = !on && steps.some((p, k) => p.n === n && k < i && i < k + p.len);
                  return (
                    <button
                      key={i}
                      type="button"
                      aria-label={`Step ${i + 1} note ${n}`}
                      onClick={() => {
                        if (s.n === n) setNote(i, null);
                        else set(i, { n, vel: s.n == null ? NEW_VEL : s.vel });
                        setSel(i);
                      }}
                      className={cn(
                        "h-4 bg-background",
                        i % perBeat === 0 && i > 0 && "border-l border-l-foreground/20",
                        n === 0 && !on && !tail && "bg-primary/5",
                        sel === i && !on && !tail && "bg-accent",
                      )}
                      style={
                        on ? { background: `color-mix(in oklch, var(--primary) ${Math.round(25 + 75 * s.vel / 9)}%, transparent)` }
                        : tail ? { background: "color-mix(in oklch, var(--primary) 25%, transparent)" } : undefined
                      }
                    />
                  );
                })}
              </div>
            ))}
          </div>
        </div>

        <div className="mt-3 overflow-hidden rounded-lg border border-border font-mono-chord text-sm" role="table" aria-label="Bass sheet">
          <div className="grid grid-cols-[2.5rem_1fr_4rem_4rem_4rem] bg-paper-shade px-2 py-1 text-[10px] uppercase tracking-wide text-muted-foreground" role="row">
            <span>Step</span><span>Name</span><span>Note</span><span>Len</span><span>Vel</span>
          </div>
          {steps.map((s, i) => (
            <div
              key={i}
              role="row"
              onClick={() => setSel(i)}
              className={cn(
                "grid grid-cols-[2.5rem_1fr_4rem_4rem_4rem] items-center border-t border-border px-2",
                i % perBeat === 0 && "border-t-foreground/20",
                (playing ? playStep === i : sel === i) && "bg-accent",
                covered[i] && "text-muted-foreground",
              )}
            >
              <span className="text-xs text-muted-foreground">{String(i + 1).padStart(2, "0")}</span>
              <span className="text-xs">{s.n == null ? "" : `${nameOf(s.n)} · ${degree(s.n)}`}</span>
              {(["n", "len", "vel"] as const).map((key) => (
                <input
                  key={key}
                  type="number"
                  inputMode="numeric"
                  aria-label={`Step ${i + 1} ${key === "n" ? "note" : key === "len" ? "length" : "velocity"}`}
                  disabled={key !== "n" && s.n == null}
                  value={s.n == null ? "" : s[key] ?? ""}
                  placeholder={key === "n" ? "--" : ""}
                  onFocus={() => setSel(i)}
                  onChange={(e) => {
                    const raw = e.target.value;
                    if (key === "n") return setNote(i, raw === "" ? null : Number(raw));
                    if (raw === "") return;
                    set(i, key === "len" ? { len: clamp(Math.round(Number(raw)), 1, perBar - i) } : { vel: clamp(Math.round(Number(raw)), 1, 9) });
                  }}
                  className="h-7 w-14 bg-transparent text-center tabular-nums outline-none focus:bg-background focus:ring-1 focus:ring-primary disabled:opacity-30"
                />
              ))}
            </div>
          ))}
        </div>

        {bass.custom && (
          <Button variant="outline" size="sm" className="mt-4" onClick={() => onChange({ custom: undefined })}>
            <RotateCcw className="h-3.5 w-3.5" /> Back to the preset
          </Button>
        )}
      </SheetContent>
    </Sheet>
  );
}
