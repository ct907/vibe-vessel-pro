import { useState } from "react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useSongStore } from "@/store/song";
import { useRecordingsStore } from "@/store/recordings";
import { cn } from "@/lib/utils";

export const TIME_SIGS = ["2/4", "3/4", "4/4", "5/4", "6/4", "6/8", "7/8", "9/8", "12/8"];

/**
 * Time signature for the song, or for one section when `sectionId` is given.
 * With chords in the way it asks whether they keep their beats or rescale to the new bar size.
 */
export function TimeSigPicker({ sectionId, className }: { sectionId?: string; className?: string }) {
  const meta = useSongStore((s) => s.meta);
  const section = useSongStore((s) => (sectionId ? s.sections.find((x) => x.id === sectionId) : undefined));
  const sections = useSongStore((s) => s.sections);
  const hasAudio = useRecordingsStore((s) => s.tracks.some((t) => t.clips.length > 0));
  const [pending, setPending] = useState<{ n: number; d: number } | null>(null);

  const sig = section?.timeSig ?? meta;
  const scope = sectionId ? sections.filter((x) => x.id === sectionId) : sections;
  const hasChords = scope.some((x) => x.chords.some((c) => c.progressionPlacement));
  const apply = (n: number, d: number, rescale: boolean) =>
    useSongStore.getState().setTimeSignature(n, d, { sectionId, rescale });

  return (
    <>
      <Select
        value={`${sig.beatsPerBar}/${sig.beatUnit}`}
        onValueChange={(v) => {
          const [n, d] = v.split("/").map((x) => parseInt(x, 10));
          if (!Number.isFinite(n) || !Number.isFinite(d)) return;
          if (hasChords) setPending({ n, d });
          else apply(n, d, false);
        }}
      >
        <SelectTrigger className={cn("h-9 w-[110px] font-mono-chord [&_.ts-song]:hidden", className)} aria-label={sectionId ? "Section time signature" : "Time signature"}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {TIME_SIGS.map((ts) => (
            <SelectItem key={ts} value={ts} className="font-mono-chord">
              {ts}
              {sectionId && ts === `${meta.beatsPerBar}/${meta.beatUnit}` && <span className="ts-song"> · song</span>}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <AlertDialog open={pending !== null} onOpenChange={(o) => { if (!o) setPending(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Change {sectionId ? "this section" : "the song"} to {pending?.n}/{pending?.d}?
            </AlertDialogTitle>
            <AlertDialogDescription>
              <strong>Keep beats</strong>: chords last as long as before and the bar lines move. Recordings stay in sync.
              <br />
              <strong>Rescale</strong>: chords stretch or shrink to keep their place in the bar
              {hasAudio ? ", so they drift against your recordings." : "."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className={hasAudio ? undefined : "bg-secondary text-secondary-foreground hover:bg-secondary/80"}
              onClick={() => { if (pending) apply(pending.n, pending.d, false); setPending(null); }}
            >
              Keep beats
            </AlertDialogAction>
            <AlertDialogAction
              className={hasAudio ? "bg-secondary text-secondary-foreground hover:bg-secondary/80" : undefined}
              onClick={() => { if (pending) apply(pending.n, pending.d, true); setPending(null); }}
            >
              Rescale
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
