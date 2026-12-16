import { useEffect, useMemo, useRef } from "react";
import { useSongStore } from "@/store/song";
import { playChord } from "@/lib/music/audio";
import { computeEffectiveOffsets } from "@/lib/music/keyChange";
import { Select, SelectContent, SelectItem, SelectTrigger } from "@/components/ui/select";
import { QUALITY_PRETTY, nashvilleLadder, pcToName, rootToPc, transposeChord, transposeKey, type ChordSymbol, type Mode, type Quality } from "@/lib/music/chords";
import { getChordColorClasses } from "@/lib/music/chordColor";
import { cn } from "@/lib/utils";

type ChordType = "maj" | "min" | "dim" | "aug" | "sus2" | "sus4" | "5";

const TYPES: { value: ChordType; label: string }[] = [
  { value: "maj", label: "Major" },
  { value: "min", label: "minor" },
  { value: "dim", label: "dim" },
  { value: "aug", label: "aug" },
  { value: "sus2", label: "sus2" },
  { value: "sus4", label: "sus4" },
  { value: "5", label: "power" },
];

/** Every quality is one Type + Ext pair, so any chord can be shown and reached. */
const EXTS: Record<ChordType, [string, Quality][]> = {
  maj: [["—", "maj"], ["6", "6"], ["6/9", "6/9"], ["7", "7"], ["maj7", "maj7"], ["add9", "add9"], ["9", "9"], ["maj9", "maj9"], ["add11", "add11"], ["maj11", "maj11"], ["13", "13"], ["maj13", "maj13"], ["7b9", "7b9"], ["7#9", "7#9"], ["7alt", "7alt"], ["9#11", "9#11"], ["maj9#11", "maj9#11"], ["13b9", "13b9"]],
  min: [["—", "min"], ["6", "min6"], ["7", "min7"], ["maj7", "minMaj7"], ["9", "min9"], ["11", "min11"], ["13", "min13"]],
  dim: [["—", "dim"], ["7", "dim7"], ["ø7", "m7b5"]],
  aug: [["—", "aug"], ["7", "7#5"]],
  sus2: [["—", "sus2"]],
  sus4: [["—", "sus4"]],
  "5": [["—", "5"]],
};

function split(q: Quality): { type: ChordType; ext: string } {
  for (const t of TYPES) {
    const hit = EXTS[t.value].find(([, quality]) => quality === q);
    if (hit) return { type: t.value, ext: hit[0] };
  }
  return { type: "maj", ext: "—" };
}

/** Nashville number with .5 for the semitone above a degree, as in Nashville input. */
const DEGREE = ["1", "1.5", "2", "2.5", "3", "4", "4.5", "5", "5.5", "6", "6.5", "7"];
const ROW = 28;

interface Item { value: string; label: string; sub?: string; tag?: string; style?: React.CSSProperties }

/**
 * One rolodex column: the value with its neighbours above and below. Drag or
 * scroll it up and down, use the arrow keys, tap a neighbour, or pick from the
 * dropdown arrow.
 */
function Wheel({ label, items, value, onChange, disabled, wrap, grow = 1 }: {
  label: string;
  items: Item[];
  value: string;
  onChange: (v: string) => void;
  disabled?: boolean;
  wrap?: boolean;
  grow?: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const idx = Math.max(0, items.findIndex((i) => i.value === value));
  const at = (i: number) => (wrap ? items[(i + items.length) % items.length] : items[i]);
  const step = (d: number) => {
    const next = wrap ? (idx + d + items.length) % items.length : Math.max(0, Math.min(items.length - 1, idx + d));
    if (next !== idx) onChange(items[next].value);
  };
  const stepRef = useRef(step);
  stepRef.current = step;
  const drag = useRef<{ y: number } | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || disabled) return;
    let acc = 0;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      acc += e.deltaY;
      if (Math.abs(acc) >= 40) {
        stepRef.current(Math.sign(acc));
        acc = 0;
      }
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [disabled]);

  const rows = [-1, 0, 1].map((d) => ({ d, item: at(idx + d) }));
  return (
    <div className="flex min-w-0 flex-col gap-0.5" style={{ flex: `${grow} 1 0%` }}>
      <span className="px-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">{label}</span>
      <div className="relative">
        <div
          ref={ref}
          role="spinbutton"
          tabIndex={disabled ? -1 : 0}
          aria-label={label}
          aria-valuetext={items[idx]?.label}
          aria-disabled={disabled}
          onKeyDown={(e) => {
            if (disabled) return;
            if (e.key === "ArrowUp") { e.preventDefault(); e.stopPropagation(); step(-1); }
            if (e.key === "ArrowDown") { e.preventDefault(); e.stopPropagation(); step(1); }
          }}
          onPointerDown={(e) => {
            if (disabled || e.button > 0) return;
            drag.current = { y: e.clientY };
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => {
            const st = drag.current;
            if (!st) return;
            const dy = e.clientY - st.y;
            if (Math.abs(dy) >= ROW * 1.125) {
              step(dy < 0 ? 1 : -1);
              st.y = e.clientY;
            }
          }}
          onPointerUp={() => { drag.current = null; }}
          onPointerCancel={() => { drag.current = null; }}
          className={cn(
            "relative touch-none select-none overflow-hidden rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-primary",
            disabled ? "opacity-40" : "cursor-ns-resize",
          )}
          style={{ height: ROW * 3, background: "var(--paper)", boxShadow: "var(--shadow-recess)" }}
        >
          <div className="pointer-events-none absolute inset-x-1 rounded-md bg-[var(--paper-card)] shadow-sm" style={{ top: ROW, height: ROW }} />
          {rows.map(({ d, item }) => (
            <div
              key={d}
              onClick={() => !disabled && d !== 0 && step(d)}
              className={cn(
                "relative mx-1 flex items-center justify-center gap-1 rounded-md pr-5 font-mono-chord",
                d === 0 ? "text-sm font-semibold text-foreground" : "text-xs text-muted-foreground/70",
              )}
              style={{ height: ROW - 2, marginTop: 1, marginBottom: 1, ...item?.style }}
            >
              {item ? (
                <>
                  <span className="truncate">{item.label}</span>
                  {item.sub && <span className="text-[10px] font-normal text-muted-foreground">{item.sub}</span>}
                  {item.tag && <span className="absolute right-6 text-[10px] font-normal text-muted-foreground">{item.tag}</span>}
                </>
              ) : null}
            </div>
          ))}
          <div
            aria-hidden
            className="pointer-events-none absolute inset-x-0.5 rounded-lg"
            style={{
              top: ROW - 1,
              height: ROW + 2,
              background: "linear-gradient(to bottom, rgba(255,255,255,0.55) 0%, rgba(255,255,255,0.12) 45%, rgba(255,255,255,0.05) 55%, rgba(255,255,255,0.3) 100%)",
              border: "1px solid rgba(255,255,255,0.75)",
              boxShadow: "inset 0 1px 1px rgba(255,255,255,0.9), inset 0 -1px 1px rgba(0,0,0,0.1), 0 1px 3px rgba(0,0,0,0.18)",
            }}
          />
        </div>
        <Select value={value} onValueChange={onChange} disabled={disabled}>
          <SelectTrigger
            aria-label={`Choose ${label.toLowerCase()}`}
            className="absolute right-0.5 top-1/2 h-7 w-5 -translate-y-1/2 border-0 bg-transparent p-0 shadow-none focus:ring-0 [&>span]:hidden"
          />
          <SelectContent>
            {items.map((i) => (
              <SelectItem key={i.value} value={i.value} className="font-mono-chord">
                {i.label}{i.sub ? `  ·  ${i.sub}` : ""}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </div>
  );
}

/** Root (name and Nashville number), Type and Ext of one chord, as three rolodex columns. */
export function ChordQualityRoller({ chord, keyRoot, keyMode = "maj", disabled, onChange, className }: {
  chord: ChordSymbol | null;
  keyRoot: string;
  keyMode?: Mode;
  disabled?: boolean;
  onChange: (c: ChordSymbol) => void;
  className?: string;
}) {
  const flat = keyRoot.includes("b") || keyRoot === "F" || !!chord?.root.includes("b");
  const keyPc = rootToPc(keyRoot);
  const diatonic = new Map(nashvilleLadder(keyRoot, keyMode).map((d) => [rootToPc(d.chord.root), d.chord.quality]));
  const roots: Item[] = Array.from({ length: 12 }, (_, i) => {
    const pc = (keyPc + i) % 12;
    const q = diatonic.get(pc);
    const name = pcToName(pc, flat);
    return { value: String(pc), label: name, style: q ? getChordColorClasses({ root: name, quality: q, display: name }).style : undefined, sub: DEGREE[i], tag: q === "maj" ? "maj" : q === "min" ? "min" : q === "dim" ? "dim" : undefined };
  });
  const { type, ext } = split(chord?.quality ?? "maj");
  const rootPc = chord ? rootToPc(chord.root) : keyPc;
  const off = disabled || !chord;

  const emit = (pc: number, quality: Quality) => {
    if (!chord) return;
    const root = pcToName(pc, flat);
    onChange({ ...chord, root, quality, display: root + QUALITY_PRETTY[quality] + (chord.bass ? `/${chord.bass}` : "") });
  };

  return (
    <div className={cn("flex items-end gap-2", className)} role="group" aria-label="Chord quality">
      <Wheel label="Root" grow={1.5} items={roots} value={String(rootPc)} wrap disabled={off} onChange={(v) => emit(Number(v), chord!.quality)} />
      <Wheel
        label="Type"
        grow={1.15}
        items={TYPES}
        value={type}
        disabled={off}
        onChange={(v) => {
          const exts = EXTS[v as ChordType];
          emit(rootPc, (exts.find(([e]) => e === ext) ?? exts[0])[1]);
        }}
      />
      <Wheel
        label="Ext"
        grow={0.85}
        items={EXTS[type].map(([e]) => ({ value: e, label: e }))}
        value={ext}
        disabled={off}
        onChange={(v) => emit(rootPc, EXTS[type].find(([e]) => e === v)![1])}
      />
    </div>
  );
}

/**
 * The toolbar's quality row for one placed chord. In a section after a key
 * change the chord is shown (and numbered) as it sounds, and written back in
 * the stored key.
 */
export function useChordQuality(chordId: string | null) {
  const sections = useSongStore((s) => s.sections);
  const progression = useSongStore((s) => s.progression);
  const keyRoot = useSongStore((s) => s.meta.keyRoot);
  const keyMode = useSongStore((s) => s.meta.keyMode);
  return useMemo(() => {
    if (!chordId) return undefined;
    const offsets = computeEffectiveOffsets(sections);
    let stored: ChordSymbol | undefined;
    let off = 0;
    sections.forEach((sec, i) => {
      const sc = sec.chords.find((c) => c.id === chordId);
      if (sc) { stored = sc.chord; off = offsets[i] ?? 0; }
    });
    stored ??= progression.flatMap((b) => b.chords).find((c) => c.id === chordId)?.chord;
    if (!stored) return undefined;
    return {
      chord: off ? transposeChord(stored, off) : stored,
      keyRoot: off ? transposeKey(keyRoot, off) : keyRoot,
      keyMode,
      onChange: (c: ChordSymbol) => {
        useSongStore.getState().setChordSymbol(chordId, off ? transposeChord(c, -off) : c);
        void playChord(c, 0.7, stored!.octave ?? 4);
      },
    };
  }, [chordId, sections, progression, keyRoot, keyMode]);
}
