import { useState } from "react";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import {
  BASS_PATTERNS, BASS_SOUNDS, PRESET_BY_VALUE, SOUND_PRESETS, resolveBass, resolveDrums, resolvePad, useSoundStore,
  type PartId, type SectionSound, type SoundPreset,
} from "@/store/sound";
import { ArpControls, BassControls, DrumControls } from "./SoundPanel";
import { ChevronDown, Drum, Guitar, Piano, RotateCcw, SlidersHorizontal } from "lucide-react";
import { GROOVES } from "@/lib/music/grooves";
import { DRUM_KITS } from "@/lib/audio/drums";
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

/** One part's controls for one section: its on/off state, its sound and pattern, and a way back to the song's. */
function PartBody({ part, sectionId }: { part: PartId; sectionId: string }) {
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
        <div className="space-y-1.5">
          <Label className="text-xs uppercase tracking-wide text-muted-foreground">Sound</Label>
          <Select
            value={own.pad?.preset ?? SONG}
            onValueChange={(v) => set(sectionId, "pad", { preset: v === SONG ? undefined : (v as SoundPreset) })}
          >
            <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value={SONG}>Song's sound ({PRESET_BY_VALUE[s.preset].label})</SelectItem>
              {SOUND_PRESETS.map((p) => <SelectItem key={p.value} value={p.value}>{p.label}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <ArpControls arp={pad.arp} onChange={(patch) => set(sectionId, "pad", { arp: { ...own.pad?.arp, ...patch } })} />
        {reset}
      </div>
    );
  }
  if (part === "bass") {
    const bass = resolveBass(s, sectionId);
    return (
      <div className="space-y-4">
        <PartState part="bass" own={own.bass?.on} songOn={s.mix.bass.on} onChange={(on) => set(sectionId, "bass", { on })} />
        <BassControls bass={bass.settings} onChange={(patch) => set(sectionId, "bass", patch)} />
        {reset}
      </div>
    );
  }
  const drums = resolveDrums(s, sectionId);
  return (
    <div className="space-y-4">
      <PartState part="drums" own={own.drums?.on} songOn={s.mix.drums.on} onChange={(on) => set(sectionId, "drums", { on })} />
      <DrumControls drums={drums.settings} onChange={(patch) => set(sectionId, "drums", patch)} />
      {reset}
    </div>
  );
}

const PART_ICON: Record<PartId, typeof Piano> = { pad: Piano, bass: Guitar, drums: Drum };

/** What a part is set to in this section, in a few words. */
function usePartSummary(part: PartId, sectionId: string) {
  const s = useSoundStore();
  const changed = !!s.sectionSound[sectionId]?.[part];
  if (part === "pad") {
    const pad = resolvePad(s, sectionId);
    return { on: pad.on, changed, text: PRESET_BY_VALUE[pad.preset].label };
  }
  if (part === "bass") {
    const { on, settings } = resolveBass(s, sectionId);
    const sound = BASS_SOUNDS.find((b) => b.value === settings.sound)?.label ?? settings.sound;
    const pattern = BASS_PATTERNS.find((b) => b.value === settings.pattern)?.label ?? settings.pattern;
    return { on, changed, text: `${sound} · ${pattern}` };
  }
  const { on, settings } = resolveDrums(s, sectionId);
  const kit = DRUM_KITS.find((k) => k.value === settings.kit)?.label ?? settings.kit;
  const groove = settings.custom ? "Edited groove" : GROOVES.find((g) => g.id === settings.genre)?.label ?? settings.genre;
  return { on, changed, text: `${kit} · ${groove}` };
}

function PartDropdown({ part, sectionId }: { part: PartId; sectionId: string }) {
  const [open, setOpen] = useState(false);
  const { on, changed, text } = usePartSummary(part, sectionId);
  const Icon = PART_ICON[part];
  return (
    <Collapsible open={open} onOpenChange={setOpen} className="rounded-lg" style={{ background: "var(--paper-card)", boxShadow: "var(--shadow-card)" }}>
      <CollapsibleTrigger asChild>
        <button type="button" className="flex w-full items-center gap-2 px-3 h-10 text-left" aria-label={`${PART_LABEL[part]} sound for this section`}>
          <Icon className="h-4 w-4 shrink-0" style={{ color: on ? "var(--primary)" : "var(--ink-soft)" }} />
          <span className="text-[11px] uppercase tracking-wide font-semibold text-muted-foreground shrink-0">{PART_LABEL[part]}</span>
          <span className={cn("min-w-0 flex-1 truncate text-sm", !on && "text-muted-foreground")}>{on ? text : "Off"}</span>
          {changed && <span className="h-1.5 w-1.5 rounded-full bg-primary shrink-0" aria-label="changed for this section" />}
          <ChevronDown className={cn("h-4 w-4 shrink-0 text-muted-foreground transition-transform", open && "rotate-180")} />
        </button>
      </CollapsibleTrigger>
      <CollapsibleContent className="px-3 pb-3 pt-1">
        <PartBody part={part} sectionId={sectionId} />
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
