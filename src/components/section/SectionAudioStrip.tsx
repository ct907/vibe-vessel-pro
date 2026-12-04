import { useMemo } from "react";
import { AudioLines } from "lucide-react";
import { useSongStore } from "@/store/song";
import { useRecordingsStore } from "@/store/recordings";
import { useUIStore } from "@/store/ui";
import { clipsOverSection, fmtTimecode, sectionTimeline } from "@/lib/music/timeline";

/**
 * Audio that crosses this section, with its start–end timecode. Audio lives on the
 * song's clock, so this only reports what overlaps; tapping opens Record view.
 */
export function SectionAudioStrip({ sectionId }: { sectionId: string }) {
  const sections = useSongStore((s) => s.sections);
  const progression = useSongStore((s) => s.progression);
  const meta = useSongStore((s) => s.meta);
  const tracks = useRecordingsStore((s) => s.tracks);
  const clips = useMemo(() => {
    const span = sectionTimeline(sections, progression, meta).find((x) => x.sectionId === sectionId);
    return span ? clipsOverSection(span, tracks) : [];
  }, [sections, progression, meta, tracks, sectionId]);

  if (!clips.length) return null;
  return (
    <div className="flex flex-wrap gap-1.5" data-testid="section-audio-strip">
      {clips.map((c) => (
        <button
          key={`${c.trackId}:${c.clipIndex}`}
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => {
            useUIStore.getState().setPendingClip({ trackId: c.trackId, blobId: c.blobId });
            useUIStore.getState().setArrangeView("track");
            useUIStore.getState().setMode("arrange");
          }}
          className="inline-flex h-7 items-center gap-1.5 rounded-full px-2.5 text-xs font-semibold text-[var(--ink)]"
          style={{ background: `color-mix(in oklch, ${c.color} 35%, var(--paper-card))`, boxShadow: "var(--shadow-recess)" }}
          aria-label={`${c.trackName}, ${fmtTimecode(c.startSec)} to ${fmtTimecode(c.endSec)}. Open in Record view`}
        >
          <AudioLines className="h-3.5 w-3.5" style={{ color: c.color }} />
          <span className="font-mono-chord">{fmtTimecode(c.startSec)}–{fmtTimecode(c.endSec)}</span>
        </button>
      ))}
    </div>
  );
}
