import { useEffect, useRef, useState } from "react";
import { patternPlayBeats, useSongStore, type LayerClip, type LayerPart } from "@/store/song";
import { resolveBass, resolveDrums, resolvePad, useSoundStore } from "@/store/sound";
import { Drum, Guitar, Piano, Play, Plus, SlidersHorizontal, Trash2, Undo2 } from "lucide-react";
import { PartDropdown } from "@/components/sound/SectionSoundSheet";
import { cn } from "@/lib/utils";
import { useUIStore } from "@/store/ui";
import { usePlaybackStore } from "@/store/playback";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

const PARTS: { part: LayerPart; label: string; Icon: typeof Piano; color: string }[] = [
  { part: "pad", label: "Pad", Icon: Piano, color: "oklch(0.86 0.07 250)" },
  { part: "bass", label: "Bass", Icon: Guitar, color: "oklch(0.86 0.08 150)" },
  { part: "drums", label: "Drums", Icon: Drum, color: "oklch(0.87 0.08 65)" },
];

type Selected = { part: LayerPart; index: number; bar: number };

/**
 * Pad, Bass and Drums as clip lanes under one line's chords. A lane with no
 * clips of its own follows the section (dashed); tap an empty lane to switch the
 * part on for this line. Every clip has grips on both edges to resize it by
 * bars; tap a clip to select it for Remove / Follow section. With the Edit
 * menu's Split tool on, tapping a clip cuts it at the nearest bar line.
 */
export function SoundLayers({ sectionId, lineId, patternId, bars, beatsPerBar }: {
  sectionId: string;
  patternId?: string;
  lineId: string;
  bars: number;
  beatsPerBar: number;
}) {
  const own = useSongStore((s) => s.sections.find((x) => x.id === sectionId)?.layerClips?.[lineId]);
  const setLayerClips = useSongStore((s) => s.setLayerClips);
  const sound = useSoundStore();
  const on: Record<LayerPart, boolean> = {
    pad: resolvePad(sound, sectionId).on,
    bass: resolveBass(sound, sectionId).on,
    drums: resolveDrums(sound, sectionId).on,
  };
  const linePlaying = usePlaybackStore((s) => !!patternId && s.current?.patternId === patternId);
  const [sel, setSel] = useState<Selected | null>(null);
  const [focusPart, setFocusPart] = useState<LayerPart | null>(null);
  const [openPart, setOpenPart] = useState<LayerPart | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!focusPart || openPart) return;
    const off = (e: PointerEvent) => { if (!rootRef.current?.contains(e.target as Node)) setFocusPart(null); };
    document.addEventListener("pointerdown", off, true);
    return () => document.removeEventListener("pointerdown", off, true);
  }, [focusPart, openPart]);
  const splitTool = useUIStore((s) => s.layerSplitTool);
  const laneRefs = useRef<Partial<Record<LayerPart, HTMLDivElement | null>>>({});
  const drag = useRef<{ part: LayerPart; index: number; edge: "start" | "end" } | null>(null);
  const draggedAt = useRef(0);

  const clipsOf = (part: LayerPart): LayerClip[] => own?.[part] ?? (on[part] ? [{ start: 0, len: bars }] : []);
  const write = (part: LayerPart, clips: LayerClip[]) => setLayerClips(sectionId, lineId, part, clips);
  const barAt = (part: LayerPart, clientX: number, round: (n: number) => number) => {
    const r = laneRefs.current[part]?.getBoundingClientRect();
    if (!r) return 0;
    return Math.max(0, Math.min(bars, round(((clientX - r.left) / r.width) * bars)));
  };

  const selClip = sel ? clipsOf(sel.part)[sel.index] : undefined;

  return (
    <div ref={rootRef} data-chord-keep className="mt-1.5 flex flex-col gap-2" aria-label="Sound layers">
      {PARTS.map(({ part, label, Icon, color }) => {
        const clips = clipsOf(part);
        const follows = !own?.[part];
        return (
          <div key={part} className="flex flex-col gap-2">
          <div className="flex items-stretch gap-2" onPointerDownCapture={() => setFocusPart(part)}>
            <div
              ref={(el) => { laneRefs.current[part] = el; }}
              role="group"
              aria-label={`${label} layer`}
              className="relative h-7 min-w-0 flex-1 select-none rounded-md"
              style={{ background: "var(--paper-shade)", boxShadow: "var(--shadow-recess)" }}
              onClick={(e) => {
                e.stopPropagation();
                if (Date.now() - draggedAt.current < 300) return;
                if ((e.target as HTMLElement).closest("[data-clip]")) return;
                const bar = barAt(part, e.clientX, Math.floor);
                if (!clips.length) {
                  write(part, [{ start: 0, len: bars }]);
                  setSel(null);
                  return;
                }
                if (bar >= bars) return;
                write(part, [...clips, { start: bar, len: 1 }]);
                setSel({ part, index: clips.filter((c) => c.start < bar).length, bar });
              }}
              onPointerMove={(e) => {
                const d = drag.current;
                if (!d || d.part !== part) return;
                const cur = clipsOf(part);
                const c = cur[d.index];
                if (!c) return;
                const prevEnd = d.index > 0 ? cur[d.index - 1].start + cur[d.index - 1].len : 0;
                const nextStart = cur[d.index + 1]?.start ?? bars;
                const end = c.start + c.len;
                const b = barAt(part, e.clientX, Math.round);
                const next = d.edge === "start"
                  ? { start: Math.max(prevEnd, Math.min(end - 1, b)), len: 0 }
                  : { start: c.start, len: Math.max(1, Math.min(nextStart, b) - c.start) };
                if (d.edge === "start") next.len = end - next.start;
                if (next.start !== c.start || next.len !== c.len) write(part, cur.map((x, i) => (i === d.index ? next : x)));
              }}
              onPointerUp={() => {
                if (drag.current) draggedAt.current = Date.now();
                drag.current = null;
              }}
              onPointerCancel={() => { drag.current = null; }}
            >
              {Array.from({ length: bars - 1 }, (_, i) => (
                <span key={i} aria-hidden className="absolute inset-y-1 w-px bg-[var(--ink-soft)]/15" style={{ left: `${((i + 1) / bars) * 100}%` }} />
              ))}
              {!clips.length && (
                <span className="pointer-events-none absolute inset-0 flex items-center gap-1 px-2 text-[10px] text-muted-foreground/70">
                  <Plus className="h-3 w-3" />{label}
                </span>
              )}
              {clips.map((c, i) => {
                const selected = sel?.part === part && sel.index === i;
                return (
                  <div
                    key={`${c.start}-${i}`}
                    data-clip
                    role="button"
                    tabIndex={0}
                    aria-label={`${label} clip, bars ${c.start + 1} to ${c.start + c.len}`}
                    aria-pressed={selected}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (splitTool) {
                        const at = barAt(part, e.clientX, Math.round);
                        if (at > c.start && at < c.start + c.len) {
                          write(part, clips.flatMap((x, k) => (k === i ? [{ start: x.start, len: at - x.start }, { start: at, len: x.start + x.len - at }] : [x])));
                        }
                        setSel(null);
                        return;
                      }
                      setSel(selected ? null : { part, index: i, bar: barAt(part, e.clientX, Math.floor) });
                    }}
                    className={cn(
                      "absolute inset-y-0.5 flex items-center gap-1 overflow-hidden rounded-[5px] px-4 text-[10px] font-semibold text-[var(--ink)]",
                      follows ? "border border-dashed border-[var(--ink-soft)]/40" : "border border-black/10",
                      selected && "ring-2 ring-primary",
                      splitTool && "cursor-crosshair",
                    )}
                    style={{
                      left: `calc(${(c.start / bars) * 100}% + 1px)`,
                      width: `calc(${(c.len / bars) * 100}% - 2px)`,
                      background: follows ? `color-mix(in oklch, ${color} 45%, transparent)` : color,
                    }}
                  >
                    <Icon className="h-3 w-3 shrink-0" />
                    <span className="truncate">{label}</span>
                    {linePlaying && (
                      <Play aria-label={`${label} playing`} className="h-2.5 w-2.5 shrink-0 animate-pulse fill-current" />
                    )}
                    {!splitTool && (["start", "end"] as const).map((edge) => (
                      <span
                        key={edge}
                        aria-label={`Drag to ${edge === "start" ? "move the start" : "move the end"}`}
                        onClick={(e) => e.stopPropagation()}
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          if (follows) write(part, clips);
                          setSel({ part, index: i, bar: c.start });
                          drag.current = { part, index: i, edge };
                          laneRefs.current[part]?.setPointerCapture(e.pointerId);
                        }}
                        className={cn(
                          "absolute inset-y-0 flex w-3.5 cursor-ew-resize touch-none items-center justify-center gap-[2px]",
                          edge === "start" ? "left-0 rounded-l-[5px]" : "right-0 rounded-r-[5px]",
                          selected ? "bg-primary/70" : "bg-black/10 hover:bg-black/20",
                        )}
                      >
                        <i className={cn("h-3 w-px rounded-full", selected ? "bg-white" : "bg-black/45")} />
                        <i className={cn("h-3 w-px rounded-full", selected ? "bg-white" : "bg-black/45")} />
                      </span>
                    ))}
                  </div>
                );
              })}
            </div>
            <div className="flex w-11 shrink-0 items-center justify-center">
              {(focusPart === part || openPart === part) && (
                <button
                  type="button"
                  aria-label={`${label} options`}
                  aria-expanded={openPart === part}
                  onClick={(e) => { e.stopPropagation(); setOpenPart(openPart === part ? null : part); }}
                  className={cn("inline-flex h-7 w-9 items-center justify-center rounded-md", openPart === part ? "bg-primary/25 text-[var(--ink)]" : "bg-[var(--paper-shade)] text-[var(--ink-soft)]")}
                  style={{ boxShadow: "var(--shadow-recess)" }}
                >
                  <SlidersHorizontal className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>
          {openPart === part && <PartDropdown part={part} sectionId={sectionId} open onOpenChange={(o) => { if (!o) setOpenPart(null); }} />}
          </div>
        );
      })}

      {sel && selClip && (
        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
          <span className="mr-1 text-[11px] text-muted-foreground">
            {PARTS.find((p) => p.part === sel.part)!.label} · bars {selClip.start + 1}–{selClip.start + selClip.len}
          </span>
          <button
            type="button"
            onClick={() => {
              write(sel.part, clipsOf(sel.part).filter((_, i) => i !== sel.index));
              setSel(null);
            }}
            className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-xs font-semibold text-destructive"
            style={{ background: "var(--paper-shade)" }}
          >
            <Trash2 className="h-3.5 w-3.5" /> Remove clip
          </button>
          {own?.[sel.part] && (
            <button
              type="button"
              onClick={() => {
                setLayerClips(sectionId, lineId, sel.part, null);
                setSel(null);
              }}
              className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-xs font-semibold"
              style={{ background: "var(--paper-shade)" }}
              title="Back to following the section's sound settings"
            >
              <Undo2 className="h-3.5 w-3.5" /> Follow section
            </button>
          )}
        </div>
      )}
      <span className="sr-only">{beatsPerBar} beats a bar</span>
    </div>
  );
}

type StripeSeg = { start: number; len: number; color: string; follows: boolean };

function Stripe({ lanes, total }: { lanes: StripeSeg[][]; total: number }) {
  if (!lanes.some((l) => l.length)) return null;
  return (
    <div aria-hidden className="mt-1 flex flex-col gap-1">
      {lanes.map((segs, i) => (
        <div key={i} className="relative h-1">
          {segs.map((c, k) => (
            <span
              key={k}
              className="absolute inset-y-0 rounded-full"
              style={{ left: `${(c.start / total) * 100}%`, width: `${(c.len / total) * 100}%`, background: c.color, opacity: c.follows ? 0.55 : 1 }}
            />
          ))}
        </div>
      ))}
    </div>
  );
}

/** Read-only 4px lanes (4px apart) mirroring every line's sound-layer clips across a section, for the Record view. */
export function SectionLayerStripe({ sectionId }: { sectionId: string }) {
  const section = useSongStore((s) => s.sections.find((x) => x.id === sectionId));
  const progression = useSongStore((s) => s.progression);
  const meta = useSongStore((s) => s.meta);
  const sound = useSoundStore();
  const on: Record<LayerPart, boolean> = {
    pad: resolvePad(sound, sectionId).on,
    bass: resolveBass(sound, sectionId).on,
    drums: resolveDrums(sound, sectionId).on,
  };
  const blocks = progression.filter((p) => (p.sectionId ?? p.id) === sectionId);
  let offset = 0;
  const lanes: StripeSeg[][] = PARTS.map(() => []);
  for (const p of blocks) {
    const bars = patternPlayBeats(p) / meta.beatsPerBar;
    const own = p.lineId ? section?.layerClips?.[p.lineId] : undefined;
    PARTS.forEach(({ part, color }, i) => {
      const clips = own?.[part] ?? (on[part] ? [{ start: 0, len: bars }] : []);
      for (const c of clips) lanes[i].push({ start: offset + c.start, len: c.len, color, follows: !own?.[part] });
    });
    offset += bars;
  }
  return offset > 0 ? <Stripe lanes={lanes} total={offset} /> : null;
}

/** Pad, Bass or Drums on every line of a section (or of the song, with no section id), off on every line, or back to following each section. */
export function LayerFillMenu({ sectionId, trigger }: { sectionId?: string; trigger: React.ReactNode }) {
  const fillLayer = useSongStore((s) => s.fillLayer);
  const scope = sectionId ? "section" : "song";
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>{trigger}</DropdownMenuTrigger>
      <DropdownMenuContent align="center" className="w-60">
        {PARTS.map(({ part, label, Icon }, i) => (
          <div key={part}>
            {i > 0 && <DropdownMenuSeparator />}
            <DropdownMenuLabel className="flex items-center gap-1.5"><Icon className="h-3.5 w-3.5" />{label}</DropdownMenuLabel>
            <DropdownMenuItem onClick={() => fillLayer(part, "all", sectionId)}>Play on every line of the {scope}</DropdownMenuItem>
            <DropdownMenuItem onClick={() => fillLayer(part, "none", sectionId)}>Leave out of the whole {scope}</DropdownMenuItem>
            <DropdownMenuItem onClick={() => fillLayer(part, "follow", sectionId)}>Follow {sectionId ? "the section's" : "each section's"} sound settings</DropdownMenuItem>
          </div>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
