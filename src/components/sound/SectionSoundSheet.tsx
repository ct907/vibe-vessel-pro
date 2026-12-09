import { useState } from "react";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import {
  BASS_PATTERNS, BASS_SOUNDS, PRESET_BY_VALUE, SOUND_PRESETS, resolveBass, resolveDrums, resolvePad, useSoundStore,
  type BassPattern, type BassSound, type PartId, type SectionSound, type SoundPreset,
} from "@/store/sound";
import { ArpControls, BassControls, DrumControls, PATTERN_OPTIONS } from "./SoundPanel";
import { DrumStepEditor } from "./DrumStepEditor";
import { BassStepEditor } from "./BassStepEditor";
import { previewBass, previewDrums } from "@/lib/music/audio";
import { useSongStore } from "@/store/song";
import { grooveFits, type DrumGenre } from "@/lib/music/grooves";
import { ChevronDown, Drum, Grid3x3, Guitar, Piano, Play, RotateCcw, SlidersHorizontal } from "lucide-react";
import { GROOVES } from "@/lib/music/grooves";
import { DRUM_KITS, type DrumKit } from "@/lib/audio/drums";
import { cn } from "@/lib/utils";

const SONG = "__song";

const PART_LABEL: Record<PartId, string> = { pad: "Pad", bass: "Bass", drums: "Drums" };

/** Song (follow the mixer) / On / Off for one part in one section. */
export function PartState({ part, own, songOn, onChange }: {
  part: PartId;
  own: boolean | undefined;
  songOn: boolean;
  onChange: (on: boolean | undefined) => void;
}) {
  const options: { value: boolean | undefined; label: string }[] = [
    { value: undefined, label: `Song (${songOn ? "on" : "off"})` },
    { value: true, label: "On" },
    { value: false, label: "Off" },
  ];
  return (
    <div className="space-y-1.5">
      <Label className="text-xs uppercase tracking-wide text-muted-foreground">{PART_LABEL[part]} in this section</Label>
      <div className="grid grid-cols-3 gap-1" role="radiogroup" aria-label={`${PART_LABEL[part]} in this section`}>
        {options.map((o) => (
          <button
            key={o.label}
            type="button"
            role="radio"
            aria-checked={own === o.value}
            onClick={() => onChange(o.value)}
            className={cn(
              "h-9 rounded-md border border-border bg-background text-sm transition-colors",
              own === o.value ? "ring-2 ring-primary bg-accent font-semibold" : "hover:bg-accent",
            )}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

function PadSoundSelect({ sectionId }: { sectionId: string }) {
  const s = useSoundStore();
  const own = s.sectionSound[sectionId]?.pad;
  return (
    <Select value={own?.preset ?? SONG} onValueChange={(v) => s.setSectionPart(sectionId, "pad", { preset: v === SONG ? undefined : (v as SoundPreset) })}>
      <SelectTrigger className="h-9" aria-label="Pad sound"><SelectValue /></SelectTrigger>
      <SelectContent>
        <SelectItem value={SONG}>Song's sound ({PRESET_BY_VALUE[s.preset].label})</SelectItem>
        {SOUND_PRESETS.map((p) => <SelectItem key={p.value} value={p.value}>{p.label}</SelectItem>)}
      </SelectContent>
    </Select>
  );
}

/** One part's controls for one section: its on/off state, its sound and pattern, and a way back to the song's. */
function PartBody({ part, sectionId, bento }: { part: PartId; sectionId: string; bento?: boolean }) {
  const s = useSoundStore();
  const own: SectionSound = s.sectionSound[sectionId] ?? {};
  const set = s.setSectionPart;
  const reset = own[part] && (
    <Button variant="ghost" size="sm" className="h-8 px-2 text-xs" onClick={() => set(sectionId, part, null)}>
      <RotateCcw className="h-3.5 w-3.5" /> Use the song's {PART_LABEL[part].toLowerCase()}
    </Button>
  );
  if (part === "pad") {
    const pad = resolvePad(s, sectionId);
    return (
      <div className="space-y-4">
        <PartState part="pad" own={own.pad?.on} songOn={s.mix.pad.on} onChange={(on) => set(sectionId, "pad", { on })} />
        {!bento && <PadSoundSelect sectionId={sectionId} />}
        <ArpControls arp={pad.arp} onChange={(patch) => set(sectionId, "pad", { arp: { ...own.pad?.arp, ...patch } })} hideTop={bento} />
        {reset}
      </div>
    );
  }
  if (part === "bass") {
    const bass = resolveBass(s, sectionId);
    return (
      <div className="space-y-4">
        <PartState part="bass" own={own.bass?.on} songOn={s.mix.bass.on} onChange={(on) => set(sectionId, "bass", { on })} />
        <BassControls bass={bass.settings} onChange={(patch) => set(sectionId, "bass", patch)} hideTop={bento} />
        {reset}
      </div>
    );
  }
  const drums = resolveDrums(s, sectionId);
  return (
    <div className="space-y-4">
      <PartState part="drums" own={own.drums?.on} songOn={s.mix.drums.on} onChange={(on) => set(sectionId, "drums", { on })} />
      <DrumControls drums={drums.settings} onChange={(patch) => set(sectionId, "drums", patch)} hideTop={bento} />
      {reset}
    </div>
  );
}

const PART_ICON: Record<PartId, typeof Piano> = { pad: Piano, bass: Guitar, drums: Drum };
type Quick = "sound" | "groove";

/** What a part is set to in this section, in a few words. */
function usePartSummary(part: PartId, sectionId: string) {
  const s = useSoundStore();
  const changed = !!s.sectionSound[sectionId]?.[part];
  if (part === "pad") {
    const pad = resolvePad(s, sectionId);
    const arp = PATTERN_OPTIONS.find((o) => o.value === pad.arp.pattern)?.label ?? pad.arp.pattern;
    return { on: pad.on, changed, text: PRESET_BY_VALUE[pad.preset].label, sound: PRESET_BY_VALUE[pad.preset].label, groove: arp };
  }
  if (part === "bass") {
    const { on, settings } = resolveBass(s, sectionId);
    const sound = BASS_SOUNDS.find((b) => b.value === settings.sound)?.label ?? settings.sound;
    const pattern = settings.custom ? "Edited" : BASS_PATTERNS.find((b) => b.value === settings.pattern)?.label ?? settings.pattern;
    return { on, changed, text: `${sound} · ${pattern}`, sound, groove: pattern };
  }
  const { on, settings } = resolveDrums(s, sectionId);
  const kit = DRUM_KITS.find((k) => k.value === settings.kit)?.label ?? settings.kit;
  const groove = settings.custom ? "Edited groove" : GROOVES.find((g) => g.id === settings.genre)?.label ?? settings.genre;
  return { on, changed, text: `${kit} · ${groove}`, sound: kit, groove };
}

const GROOVE_LABEL: Record<PartId, string> = { pad: "Pattern", bass: "Bass line", drums: "Groove" };

function Tile({ title, active, className, children }: { title: string; active?: boolean; className?: string; children: React.ReactNode }) {
  return (
    <div
      className={cn("space-y-2 rounded-xl p-2.5", active && "ring-2 ring-primary", className)}
      style={{ background: "var(--paper)", boxShadow: "var(--shadow-recess)" }}
    >
      <div className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">{title}</div>
      {children}
    </div>
  );
}

/** The part's sound as a quick control: the pad preset, bass sound or drum kit. */
function SoundTile({ part, sectionId, active }: { part: PartId; sectionId: string; active?: boolean }) {
  const s = useSoundStore();
  const set = s.setSectionPart;
  if (part === "pad") return <Tile title="Sound" active={active}><PadSoundSelect sectionId={sectionId} /></Tile>;
  if (part === "bass") {
    const { settings } = resolveBass(s, sectionId);
    return (
      <Tile title="Sound" active={active}>
        <div className="flex items-center gap-1.5">
          <Select value={settings.sound} onValueChange={(v) => set(sectionId, "bass", { sound: v as BassSound })}>
            <SelectTrigger className="h-9 min-w-0 flex-1" aria-label="Bass sound"><SelectValue /></SelectTrigger>
            <SelectContent>{BASS_SOUNDS.map((b) => <SelectItem key={b.value} value={b.value}>{b.label}</SelectItem>)}</SelectContent>
          </Select>
          <Button size="icon" variant="outline" className="h-9 w-9 shrink-0" onClick={() => void previewBass(settings.sound)} aria-label="Preview bass">
            <Play className="h-4 w-4" />
          </Button>
        </div>
      </Tile>
    );
  }
  const { settings } = resolveDrums(s, sectionId);
  return (
    <Tile title="Kit" active={active}>
      <Select value={settings.kit} onValueChange={(v) => set(sectionId, "drums", { kit: v as DrumKit })}>
        <SelectTrigger className="h-9" aria-label="Drum kit"><SelectValue /></SelectTrigger>
        <SelectContent>{DRUM_KITS.map((k) => <SelectItem key={k.value} value={k.value}>{k.label}</SelectItem>)}</SelectContent>
      </Select>
    </Tile>
  );
}

/** The part's pattern as a quick control: the arpeggio, the bass line or the drum groove, with its editor. */
function GrooveTile({ part, sectionId, active }: { part: PartId; sectionId: string; active?: boolean }) {
  const s = useSoundStore();
  const set = s.setSectionPart;
  const beatsPerBar = useSongStore((st) => st.meta.beatsPerBar);
  const beatUnit = useSongStore((st) => st.meta.beatUnit);
  const [editorOpen, setEditorOpen] = useState(false);
  if (part === "pad") {
    const pad = resolvePad(s, sectionId);
    return (
      <Tile title="Pattern" active={active}>
        <Select value={pad.arp.pattern} onValueChange={(v) => set(sectionId, "pad", { arp: { ...s.sectionSound[sectionId]?.pad?.arp, pattern: v as typeof pad.arp.pattern } })}>
          <SelectTrigger className="h-9" aria-label="Pad pattern"><SelectValue /></SelectTrigger>
          <SelectContent>{PATTERN_OPTIONS.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}</SelectContent>
        </Select>
      </Tile>
    );
  }
  if (part === "bass") {
    const { settings } = resolveBass(s, sectionId);
    const patch = (p: Partial<typeof settings>) => set(sectionId, "bass", p);
    return (
      <Tile title="Bass line" active={active}>
        <Select value={settings.custom ? "__edited" : settings.pattern} onValueChange={(v) => patch({ pattern: v as BassPattern, custom: undefined })}>
          <SelectTrigger className="h-9" aria-label="Bass pattern"><SelectValue /></SelectTrigger>
          <SelectContent>
            {settings.custom && <SelectItem value="__edited">Your bass line</SelectItem>}
            {BASS_PATTERNS.map((b) => <SelectItem key={b.value} value={b.value}>{b.label}</SelectItem>)}
          </SelectContent>
        </Select>
        <Button variant="outline" size="sm" className="w-full" onClick={() => setEditorOpen(true)}>
          <Grid3x3 className="h-3.5 w-3.5" /> Edit
        </Button>
        <BassStepEditor bass={settings} onChange={patch} open={editorOpen} onOpenChange={setEditorOpen} />
      </Tile>
    );
  }
  const { settings } = resolveDrums(s, sectionId);
  const genres = GROOVES.filter((g) => grooveFits(g, beatsPerBar, beatUnit));
  const genre = genres.some((g) => g.id === settings.genre) ? settings.genre : "basic";
  const patch = (p: Partial<typeof settings>) => set(sectionId, "drums", p);
  return (
    <Tile title="Groove" active={active}>
      <Select value={genre} onValueChange={(v) => patch({ genre: v as DrumGenre, custom: undefined, stepVelocity: undefined })}>
        <SelectTrigger className="h-9" aria-label="Groove"><SelectValue placeholder={settings.custom ? "Your groove" : undefined} /></SelectTrigger>
        <SelectContent>{genres.map((g) => <SelectItem key={g.id} value={g.id}>{g.label}</SelectItem>)}</SelectContent>
      </Select>
      <div className="flex gap-1.5">
        <Button variant="outline" size="sm" className="flex-1" onClick={() => setEditorOpen(true)}>
          <Grid3x3 className="h-3.5 w-3.5" /> Edit
        </Button>
        <Button size="icon" variant="outline" className="h-9 w-9 shrink-0" onClick={() => void previewDrums(settings)} aria-label="Preview drums">
          <Play className="h-4 w-4" />
        </Button>
      </div>
      <DrumStepEditor drums={settings} onChange={patch} open={editorOpen} onOpenChange={setEditorOpen} />
    </Tile>
  );
}

export function PartDropdown({ part, sectionId, open: openProp, onOpenChange }: { part: PartId; sectionId: string; open?: boolean; onOpenChange?: (o: boolean) => void }) {
  const [openInner, setOpenInner] = useState(false);
  const open = openProp ?? openInner;
  const setOpen = (o: boolean) => { setOpenInner(o); onOpenChange?.(o); };
  const [quick, setQuick] = useState<Quick | null>(null);
  const { on, changed, text, sound, groove } = usePartSummary(part, sectionId);
  const Icon = PART_ICON[part];
  const chips: { key: Quick; label: string; value: string }[] = [
    { key: "sound", label: part === "drums" ? "Kit" : "Sound", value: sound },
    { key: "groove", label: GROOVE_LABEL[part], value: groove },
  ];
  return (
    <Collapsible open={open} onOpenChange={setOpen} className="rounded-xl" style={{ background: "var(--paper-card)", boxShadow: "var(--shadow-card)" }}>
      <CollapsibleTrigger asChild>
        <button type="button" className="flex w-full items-center gap-2 px-3 h-10 text-left" aria-label={`${PART_LABEL[part]} sound for this section`}>
          <Icon className="h-4 w-4 shrink-0" style={{ color: on ? "var(--primary)" : "var(--ink-soft)" }} />
          <span className="text-[11px] uppercase tracking-wide font-semibold text-muted-foreground shrink-0">{PART_LABEL[part]}</span>
          <span className={cn("min-w-0 flex-1 truncate text-sm", !on && "text-muted-foreground")}>{on ? text : "Off"}</span>
          {changed && <span className="h-1.5 w-1.5 rounded-full bg-primary shrink-0" aria-label="changed for this section" />}
          <ChevronDown className={cn("h-4 w-4 shrink-0 text-muted-foreground transition-transform", open && "rotate-180")} />
        </button>
      </CollapsibleTrigger>
      {!open && <div className="grid grid-cols-2 gap-1.5 px-2 pb-2" role="group" aria-label={`${PART_LABEL[part]} quick controls`}>
        {chips.map((c) => (
          <button
            key={c.key}
            type="button"
            aria-pressed={quick === c.key}
            onClick={() => setQuick(quick === c.key ? null : c.key)}
            className={cn(
              "flex min-w-0 flex-col rounded-lg px-2.5 py-1 text-left transition-colors",
              quick === c.key ? "bg-accent ring-2 ring-primary" : "bg-paper-shade hover:bg-accent",
            )}
          >
            <span className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">{c.label}</span>
            <span className="truncate text-xs">{c.value}</span>
          </button>
        ))}
      </div>}
      {quick && !open && (
        <div className="px-2 pb-2">
          {quick === "sound" ? <SoundTile part={part} sectionId={sectionId} /> : <GrooveTile part={part} sectionId={sectionId} />}
        </div>
      )}
      <CollapsibleContent className="px-2 pb-2">
        <div className="grid grid-cols-2 gap-2">
          <SoundTile part={part} sectionId={sectionId} active={quick === "sound"} />
          <GrooveTile part={part} sectionId={sectionId} active={quick === "groove"} />
          <Tile title="More" className="col-span-2">
            <PartBody part={part} sectionId={sectionId} bento />
          </Tile>
        </div>
      </CollapsibleContent>
    </Collapsible>
  );
}

/** Section sound as one dropdown cell: the closed cell names the parts that play; open, it lists Pad, Bass and Drums, each its own dropdown. */
export function SectionSoundDropdowns({ sectionId, open, onOpenChange, className }: {
  sectionId: string;
  open: boolean;
  onOpenChange: (o: boolean) => void;
  className?: string;
}) {
  const pad = usePartSummary("pad", sectionId);
  const bass = usePartSummary("bass", sectionId);
  const drums = usePartSummary("drums", sectionId);
  const playing = [pad.on && "Pad", bass.on && "Bass", drums.on && "Drums"].filter(Boolean).join(" · ");
  const changed = pad.changed || bass.changed || drums.changed;
  return (
    <Collapsible open={open} onOpenChange={onOpenChange} className={cn("rounded-lg", className)} style={{ background: "var(--paper-shade)" }} data-section-sound={sectionId}>
      <CollapsibleTrigger asChild>
        <button type="button" className="flex w-full items-center gap-2 px-3 h-10 text-left" aria-label="Sound for this section">
          <SlidersHorizontal className="h-4 w-4 shrink-0" style={{ color: "var(--primary)" }} />
          <span className="min-w-0 flex-1 truncate text-sm">
            <span className="text-[11px] uppercase tracking-wide font-semibold text-muted-foreground">Sound</span>
            <span className="ml-1.5 text-muted-foreground">{playing || "off"}</span>
          </span>
          {changed && <span className="h-1.5 w-1.5 rounded-full bg-primary shrink-0" aria-label="changed for this section" />}
          <ChevronDown className={cn("h-4 w-4 shrink-0 text-muted-foreground transition-transform", open && "rotate-180")} />
        </button>
      </CollapsibleTrigger>
      <CollapsibleContent className="px-2 pb-2 space-y-1.5">
        {(["pad", "bass", "drums"] as const).map((part) => <PartDropdown key={part} part={part} sectionId={sectionId} />)}
      </CollapsibleContent>
    </Collapsible>
  );
}

/** Each part's sound and pattern for one section; anything left alone follows the song. */
export function SectionSoundSheet({ sectionId, label, open, onOpenChange }: {
  sectionId: string;
  label: string;
  open: boolean;
  onOpenChange: (b: boolean) => void;
}) {
  const s = useSoundStore();
  const [tab, setTab] = useState<PartId>("pad");
  const own: SectionSound = s.sectionSound[sectionId] ?? {};
  const tabLabel = (part: PartId, Icon: typeof Piano) => (
    <span className="flex items-center gap-1.5">
      <Icon className="h-4 w-4" />
      {PART_LABEL[part]}
      {own[part] && <span className="h-1.5 w-1.5 rounded-full bg-primary" aria-label="changed for this section" />}
    </span>
  );

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full sm:max-w-md overflow-y-auto">
        <SheetHeader>
          <SheetTitle>{label || "Section"} sound</SheetTitle>
          <SheetDescription>Changes here apply to this section only. Anything you leave alone follows the song.</SheetDescription>
        </SheetHeader>
        <Tabs value={tab} onValueChange={(v) => setTab(v as PartId)} className="mt-4">
          <TabsList className="w-full">
            <TabsTrigger value="pad" className="flex-1">{tabLabel("pad", Piano)}</TabsTrigger>
            <TabsTrigger value="bass" className="flex-1">{tabLabel("bass", Guitar)}</TabsTrigger>
            <TabsTrigger value="drums" className="flex-1">{tabLabel("drums", Drum)}</TabsTrigger>
          </TabsList>
          {(["pad", "bass", "drums"] as const).map((part) => (
            <TabsContent key={part} value={part} className="mt-4">
              <PartBody part={part} sectionId={sectionId} />
            </TabsContent>
          ))}
        </Tabs>
      </SheetContent>
    </Sheet>
  );
}
