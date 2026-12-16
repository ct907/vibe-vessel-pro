import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Mic, Pencil, Piano } from "lucide-react";
import { JamCanvas } from "@/components/chord/JamCanvas";
import { chordSlotWidth } from "@/lib/music/chordLayout";
import type { ChordSymbol, Mode } from "@/lib/music/chords";
import { useSongStore, CHORD_ROW_SLOTS } from "@/store/song";
import { useTakesStore } from "@/store/takes";
import { useRecordingsStore } from "@/store/recordings";
import { useOnboardingStore } from "@/store/onboarding";
import { useUIStore } from "@/store/ui";
import { commitCurrentSongToRecents } from "@/lib/recent-projects";

const REVEAL_MS = 2000;

export default function Landing() {
  const navigate = useNavigate();
  const resetSong = useSongStore((s) => s.resetSong);
  const [jamOpen, setJamOpen] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>();

  useEffect(() => () => clearTimeout(timer.current), []);

  const newSong = () => {
    // The current song (with its recordings) stays in the library.
    void commitCurrentSongToRecents();
    resetSong();
    useTakesStore.getState().clear();
    useRecordingsStore.getState().clear();
    useOnboardingStore.getState().resetForNewSong();
  };
  // The editor is already mounted under this page. Fading the page out is what
  // fades the chosen view in; the route changes once the fade has finished.
  const reveal = (to: string) => {
    setLeaving(true);
    timer.current = setTimeout(() => navigate(to), REVEAL_MS);
  };
  const startCapture = (capture: "record" | "lyrics") => {
    newSong();
    useUIStore.getState().setMode(capture === "record" ? "arrange" : "write");
    if (capture === "record") useUIStore.getState().setArrangeView("track");
    reveal(`/app?capture=${capture}`);
  };
  // Jam: the capture becomes a new song, in the key it started in, and opens in Chords view.
  const jamToNewSong = (chords: ChordSymbol[], key: { root: string; mode: Mode }) => {
    newSong();
    useUIStore.getState().setMode("arrange");
    useUIStore.getState().setArrangeView("chords");
    const { setKey, placeChordInSlot, autoLayoutSection } = useSongStore.getState();
    setKey(key.root, key.mode);
    const { sections } = useSongStore.getState();
    const section = sections[0];
    const lineId = section.lines[0].id;
    let slot = 0;
    for (const chord of chords) {
      const placed = placeChordInSlot(section.id, lineId, slot, chord);
      slot = Math.min(CHORD_ROW_SLOTS - 1, (placed?.slotIndex ?? slot) + chordSlotWidth(chord.display) + 1);
    }
    if (chords.length > 1) autoLayoutSection(section.id, window.innerWidth, 28);
    setJamOpen(false);
    reveal("/app");
  };

  const cta = "btn-sculpt-cta flex h-[88px] w-full flex-col items-center justify-center gap-2 rounded-xl type-body font-bold";
  return (
    <div
      className="fixed inset-0 z-50 bg-paper text-foreground overflow-y-auto transition-opacity ease-in-out"
      style={{ opacity: leaving ? 0 : 1, transitionDuration: `${REVEAL_MS}ms`, pointerEvents: leaving ? "none" : undefined }}
    >
      <main className="mx-auto flex min-h-full w-full max-w-md flex-col px-6 pt-8 pb-10">
        <h1 role="img" aria-label="felt." className="flex shrink-0 items-center self-start font-normal">
          <span aria-hidden className="logomark-ink" style={{ fontFamily: '"Noto Music"', fontSize: 64, lineHeight: "54px", marginTop: 5 }}>
            𝆑
          </span>
          <span aria-hidden className="logomark-ink" style={{ fontFamily: '"Noto Music"', fontSize: 40, fontStyle: "italic", lineHeight: "54px", marginLeft: -10 }}>
            elt.
          </span>
        </h1>

        <div className="flex flex-1 items-center justify-center">
          <div className="grid w-full max-w-[320px] grid-cols-3 gap-3">
            <button type="button" className={cta} onClick={() => startCapture("lyrics")}>
              <Pencil className="h-6 w-6" strokeWidth={1.75} />
              Write
            </button>
            <button type="button" className={cta} onClick={() => setJamOpen(true)}>
              <Piano className="h-6 w-6" strokeWidth={1.75} />
              Jam
            </button>
            <button type="button" className={cta} onClick={() => startCapture("record")}>
              <Mic className="h-6 w-6" strokeWidth={1.75} />
              Record
            </button>
          </div>
        </div>

        {jamOpen && (
          <JamCanvas targetLabel="New song" onCommit={jamToNewSong} onClose={() => setJamOpen(false)} />
        )}
      </main>
    </div>
  );
}
