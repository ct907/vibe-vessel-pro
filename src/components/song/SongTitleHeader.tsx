import { useLayoutEffect, useRef } from "react";
import { useSongStore } from "@/store/song";
import { SongAttributesMenu } from "./SongAttributesMenu";

interface Props {
  /** Which tab is currently active — drives which menu items are enabled. */
  activeTab: "lyrics" | "chords" | "progressions" | "recordings" | "voicekey";
  /** Optional control rendered beside the Key·Time·BPM pill (e.g. Track/Chords toggle). */
  metaSlot?: React.ReactNode;
}

export function SongTitleHeader({ activeTab, metaSlot }: Props) {
  const meta = useSongStore((s) => s.meta);
  const setTitle = useSongStore((s) => s.setTitle);
  const setDescription = useSongStore((s) => s.setDescription);

  const taRef = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const ta = taRef.current;
    if (!ta) return;
    ta.style.height = "auto";
    ta.style.height = `${ta.scrollHeight}px`;
  }, [meta.title]);

  const descRef = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const ta = descRef.current;
    if (!ta) return;
    ta.style.height = "auto";
    ta.style.height = `${ta.scrollHeight}px`;
  }, [meta.description]);


  return (
    <div className="mx-auto w-full max-w-6xl pt-4 md:grid md:grid-cols-5 md:gap-6">
    <div className="min-w-0 pr-4 md:col-span-3 md:pr-0">
      <div className="flex items-start gap-2 relative">
        <textarea
          ref={taRef}
          value={meta.title}
          onChange={(e) => setTitle(e.target.value.replace(/\n/g, ""))}
          placeholder="Song Title"
          rows={1}
          className="w-full min-w-0 resize-none overflow-hidden bg-transparent border-0 outline-none font-display type-title leading-tight text-foreground placeholder:text-muted-foreground/50 px-1 py-1 break-words text-left font-bold mt-1.5"
        />
      </div>
      <div className="grid grid-cols-2 items-start gap-2">
        <textarea
          ref={descRef}
          value={meta.description ?? ""}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Add liner notes…"
          rows={1}
          style={{ background: "var(--paper-shade)" }}
          className="w-full min-w-0 resize-none overflow-hidden rounded-full border-0 outline-none type-label leading-snug text-ink-soft placeholder:text-muted-foreground/50 px-3 py-0.5 break-words text-left"
        />
        <div className="flex min-w-0 flex-wrap items-center justify-start gap-2">
          <SongAttributesMenu activeTab={activeTab} />
          {metaSlot}
        </div>
      </div>
    </div>
    </div>
  );
}
