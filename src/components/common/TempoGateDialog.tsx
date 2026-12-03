import { useEffect, useRef, useState } from "react";
import { create } from "zustand";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { isTempoSet, useSongStore } from "@/store/song";

const TIME_SIGS = ["2/4", "3/4", "4/4", "5/4", "6/4", "6/8", "7/8", "9/8", "12/8"];

const useGate = create<{ open: boolean; resolve: ((ok: boolean) => void) | null }>(() => ({ open: false, resolve: null }));

/** Resolves true when the song has a tempo (asking the user first if it doesn't), false if they back out. */
export function ensureTempo(): Promise<boolean> {
  if (isTempoSet(useSongStore.getState().meta)) return Promise.resolve(true);
  useGate.getState().resolve?.(false);
  return new Promise((resolve) => useGate.setState({ open: true, resolve }));
}

export function TempoGateDialog() {
  const { open, resolve } = useGate();
  const meta = useSongStore((s) => s.meta);
  const setBpm = useSongStore((s) => s.setBpm);
  const setTimeSignature = useSongStore((s) => s.setTimeSignature);
  const [tapBpm, setTapBpm] = useState<number | null>(null);
  const [timeSig, setTimeSig] = useState("4/4");
  const taps = useRef<number[]>([]);
  const idle = useRef<ReturnType<typeof setTimeout>>();

  useEffect(() => {
    if (!open) return;
    setTapBpm(null);
    taps.current = [];
    setTimeSig(`${meta.beatsPerBar}/${meta.beatUnit}`);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const tap = () => {
    taps.current = [...taps.current.slice(-7), Date.now()];
    if (taps.current.length >= 2) {
      const gaps = taps.current.slice(1).map((t, i) => t - taps.current[i]);
      const avg = gaps.reduce((a, b) => a + b) / gaps.length;
      setTapBpm(Math.max(40, Math.min(220, Math.round(60000 / avg))));
    }
    clearTimeout(idle.current);
    idle.current = setTimeout(() => { taps.current = []; }, 3000);
  };

  const finish = (ok: boolean) => {
    if (ok) {
      const [beats, unit] = timeSig.split("/").map(Number);
      setBpm(tapBpm ?? meta.bpm);
      if (beats !== meta.beatsPerBar || unit !== meta.beatUnit) setTimeSignature(beats, unit);
    }
    useGate.setState({ open: false, resolve: null });
    resolve?.(ok);
  };

  const bpm = tapBpm ?? meta.bpm;

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) finish(false); }}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Set your tempo</DialogTitle>
          <DialogDescription>
            Recordings sit on the song's clock, so tap along to the beat you're hearing. You can change it later.
          </DialogDescription>
        </DialogHeader>
        <button
          type="button"
          onClick={tap}
          className="btn-sculpt-amber w-full h-24 rounded-2xl flex flex-col items-center justify-center"
        >
          <span className="text-4xl font-display font-bold leading-none">{bpm}</span>
          <span className="type-label uppercase tracking-wide opacity-80">{tapBpm ? "bpm · keep tapping" : "tap to the beat"}</span>
        </button>
        <label className="flex items-center justify-between gap-3 type-label text-muted-foreground">
          Time signature
          <Select value={timeSig} onValueChange={setTimeSig}>
            <SelectTrigger className="w-24" aria-label="Time signature"><SelectValue /></SelectTrigger>
            <SelectContent>
              {TIME_SIGS.map((ts) => <SelectItem key={ts} value={ts}>{ts}</SelectItem>)}
            </SelectContent>
          </Select>
        </label>
        <button
          type="button"
          onClick={() => finish(true)}
          className="btn-sculpt-cocoa w-full h-11 rounded-xl font-semibold"
        >
          {tapBpm ? `Record at ${bpm} BPM` : `Use ${bpm} BPM and record`}
        </button>
      </DialogContent>
    </Dialog>
  );
}
