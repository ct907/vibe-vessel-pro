import { useState } from "react";
import { nanoid } from "nanoid";
import { toast } from "sonner";
import { Gauge } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Slider } from "@/components/ui/slider";
import { useRecordingsStore, type RecClip, type RecTrack } from "@/store/recordings";
import { getAudioBlob, putAudioBlob } from "@/lib/audio/blob-store";
import { decodeBlob, invalidatePeaks } from "@/lib/audio/waveform";
import { clearDecodedCache } from "@/lib/audio/recordings-engine";
import { MAX_STRETCH } from "@/lib/audio/stretch";

const WARN_AT = 0.15;

/**
 * Bake a pitch-preserving speed change into a clip, always from the untouched
 * original. `rate` is the total speed against the original (1.1 = 10% faster).
 * Returns the clip's new blob id.
 */
export async function stretchClip(track: RecTrack, clip: RecClip, rate: number): Promise<string> {
  const current = clip.stretch?.rate ?? 1;
  const sourceId = clip.stretch?.originalBlobId ?? clip.blobId;
  const blob = await getAudioBlob(sourceId);
  if (!blob) throw new Error("original audio is missing");
  const { bakeStretch } = await import("@/lib/audio/stretch");
  const baked = await bakeStretch(await decodeBlob(blob), rate);
  const newId = nanoid();
  await putAudioBlob(newId, baked);
  const old = clip.blobId;
  useRecordingsStore.getState().applyClipStretch(track.id, old, newId, rate / current);
  if (clip.stretch) {
    clearDecodedCache(old);
    invalidatePeaks(old);
  }
  return newId;
}

/** The speed that makes the clip's body fill a whole number of bars, if one is within the stretch limit. */
export function fitToBars(clip: RecClip, secPerBar: number): { bars: number; rate: number } | null {
  const current = clip.stretch?.rate ?? 1;
  const body = clip.trimEndSec - clip.trimStartSec;
  const bars = Math.max(1, Math.round(body / secPerBar));
  const rate = current * (body / (bars * secPerBar));
  if (Math.abs(rate - 1) > MAX_STRETCH + 1e-9 || Math.abs(rate - current) < 0.005) return null;
  return { bars, rate };
}

/** Pitch-preserving speed change for the selected clip. Always baked from the untouched original. */
export function StretchButton({ track, clip, secPerBar, onSwapped }: { track: RecTrack; clip: RecClip; secPerBar: number; onSwapped: (blobId: string) => void }) {
  const current = clip.stretch?.rate ?? 1;
  const fit = fitToBars(clip, secPerBar);
  const [pct, setPct] = useState(Math.round(current * 100));
  const [busy, setBusy] = useState(false);
  const total = pct / 100;
  const heavy = Math.abs(total - 1) > WARN_AT;

  const run = async (rate: number) => {
    setBusy(true);
    try {
      onSwapped(await stretchClip(track, clip, rate));
      setPct(Math.round(rate * 100));
    } catch {
      toast.error("Couldn't stretch this clip");
    } finally {
      setBusy(false);
    }
  };

  const revert = () => {
    const restored = useRecordingsStore.getState().revertClipStretch(track.id, clip.blobId);
    if (restored) {
      setPct(100);
      onSwapped(restored);
    }
  };

  return (
    <Popover>
      <PopoverTrigger asChild>
        <button type="button" className="btn-sculpt-cream inline-flex h-7 items-center gap-1 rounded-lg px-2.5 text-[11px] font-semibold">
          <Gauge className="h-3.5 w-3.5" /> Stretch{clip.stretch ? ` ${Math.round(current * 100)}%` : ""}
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-64 space-y-3 p-3">
        <div className="flex items-baseline justify-between">
          <span className="text-xs font-bold text-ink">Speed</span>
          <span className="font-mono-chord text-xs">{pct}%</span>
        </div>
        <Slider
          aria-label="Clip speed"
          min={Math.round((1 - MAX_STRETCH) * 100)}
          max={Math.round((1 + MAX_STRETCH) * 100)}
          step={1}
          value={[pct]}
          onValueChange={([v]) => setPct(v)}
        />
        <p className="text-[11px] text-ink-soft">
          {heavy ? "Big changes can sound less natural." : "Pitch stays the same."} Limited to ±25%. The original is kept.
        </p>
        <div className="flex gap-2">
          <button
            type="button"
            disabled={busy || pct === Math.round(current * 100)}
            onClick={() => void run(total)}
            className="btn-sculpt-amber inline-flex h-8 flex-1 items-center justify-center rounded-lg px-3 text-xs font-semibold disabled:opacity-50"
          >
            {busy ? "Stretching…" : "Apply"}
          </button>
          {fit && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void run(fit.rate)}
              className="btn-sculpt-cream inline-flex h-8 items-center rounded-lg px-3 text-xs font-semibold"
              title={`Speed ${Math.round(fit.rate * 100)}%`}
            >
              Fit {fit.bars} bar{fit.bars === 1 ? "" : "s"}
            </button>
          )}
          {clip.stretch && (
            <button type="button" disabled={busy} onClick={revert} className="btn-sculpt-cream inline-flex h-8 items-center rounded-lg px-3 text-xs font-semibold">
              Revert
            </button>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
