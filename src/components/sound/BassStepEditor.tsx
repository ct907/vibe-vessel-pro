import { useState } from "react";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { stepsPerBar } from "@/lib/music/grooves";
import { BASS_STEP_BEATS } from "@/lib/music/arrangement";
import { previewBass } from "@/lib/music/audio";
import { useSongStore } from "@/store/song";
import type { BassSettings, BassStep } from "@/store/sound";
import { Play, RotateCcw } from "lucide-react";
import { cn } from "@/lib/utils";

const LOW = -7;
const HIGH = 12;
const ROWS = Array.from({ length: HIGH - LOW + 1 }, (_, i) => HIGH - i);
const NAMES: Record<number, string> = { 0: "R", 3: "m3", 4: "M3", 5: "4", 7: "5", 10: "b7", 11: "7", 12: "8" };
const noteName = (n: number | null) => (n == null ? "" : n < 0 ? `${NAMES[n + 12] ?? n}↓` : NAMES[n] ?? String(n));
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
            <Button size="icon" variant="outline" className="h-8 w-8" onClick={() => void previewBass(bass.sound)} aria-label="Preview bass">
              <Play className="h-4 w-4" />
            </Button>
          </SheetTitle>
          <SheetDescription>
            One bar that repeats from every chord change. Note is semitones from the chord's root (0 = root, 7 = fifth, 12 = octave); length is in steps; velocity is 1–9. Tap the roll or type in the sheet.
          </SheetDescription>
        </SheetHeader>

        <div className="mt-4 overflow-x-auto pb-2" aria-label="Piano roll">
          <div className="inline-grid gap-px rounded-md border border-border bg-border" style={{ gridTemplateColumns: `1.75rem repeat(${perBar}, 1.5rem)` }}>
            {ROWS.map((n) => (
              <div key={n} className="contents">
                <div className={cn("flex h-4 items-center justify-end bg-paper-shade pr-1 text-[9px] text-muted-foreground", n === 0 && "font-semibold text-primary")}>
                  {n === 0 || NAMES[n] ? NAMES[n] : ""}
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
                sel === i && "bg-accent",
                covered[i] && "text-muted-foreground",
              )}
            >
              <span className="text-xs text-muted-foreground">{String(i + 1).padStart(2, "0")}</span>
              <span className="text-xs">{noteName(s.n)}</span>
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
