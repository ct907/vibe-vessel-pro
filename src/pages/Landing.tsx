import { useEffect, useRef, useState, type CSSProperties } from "react";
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
import { ALL_CHIP_STYLES } from "@/lib/music/chordColor";
import { useTheme } from "@/hooks/use-theme";

const REVEAL_MS = 2000;

const LYRICS_STYLE: CSSProperties = { background: "var(--section-tint-purple)" };
const CHORDS_STYLE: CSSProperties = { background: "var(--section-tint-amber)" };
const RECORD_STYLE: CSSProperties = { background: "var(--section-tint-rose)" };
const ARRANGE_STYLE: CSSProperties = { background: "var(--section-tint-green)" };

function TaglineChip({ label, style }: { label: string; style: CSSProperties }) {
  return (
    <span
      className="noise-texture-chip inline-flex items-center rounded-md px-1.5 py-0.5 type-label font-semibold"
      style={{ ...style, color: "var(--ink)" }}
    >
      {label}
    </span>
  );
}

const BG_CHIP_COUNT = 16;
const BG_BLURS_PX = [4, 8, 12];
const BG_OPACITIES = [0.2, 0.4, 0.6];
const BG_WIDTH_PX = [8, 64];
const BG_FADE_S = 2;
const pick = <T,>(xs: T[]) => xs[Math.floor(Math.random() * xs.length)];
const randomSpot = () => ({ top: Math.random() * 100, left: Math.random() * 100 });

function BackgroundChip() {
  const [spot, setSpot] = useState(randomSpot);
  const [chip] = useState(() => {
    const width = BG_WIDTH_PX[0] + Math.random() * (BG_WIDTH_PX[1] - BG_WIDTH_PX[0]);
    return {
      width,
      blur: pick(BG_BLURS_PX),
      peak: pick(BG_OPACITIES),
      delay: -Math.random() * BG_FADE_S * 2,
      style: pick(ALL_CHIP_STYLES),
    };
  });
  return (
    <span
      className="noise-texture-chip animate-chip-cycle rounded-md"
      // Each cycle ends at opacity 0, so the move to a new spot is never seen.
      onAnimationIteration={() => setSpot(randomSpot())}
      style={{
        position: "absolute",
        top: `${spot.top}%`,
        left: `${spot.left}%`,
        width: chip.width,
        height: Math.max(6, chip.width * 0.5),
        transform: "translate(-50%, -50%)",
        filter: `saturate(3) blur(${chip.blur}px)`,
        animationDuration: `${BG_FADE_S * 2}s`,
        animationDelay: `${chip.delay}s`,
        ["--chip-peak" as string]: chip.peak,
        ...chip.style,
      }}
    />
  );
}

function PulsingChipBackground() {
  const { theme } = useTheme();
  return (
    <div
      aria-hidden
      className="pointer-events-none fixed inset-0 overflow-hidden"
      style={{ mixBlendMode: theme === "dark" ? "soft-light" : "multiply" }}
    >
      {Array.from({ length: BG_CHIP_COUNT }, (_, i) => (
        <BackgroundChip key={i} />
      ))}
    </div>
  );
}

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

  const cta = "btn-sculpt-cocoa flex h-[88px] w-full flex-col items-center justify-center gap-2 rounded-xl type-body font-bold";
  return (
    <div
      className="fixed inset-0 z-50 bg-paper text-foreground overflow-y-auto transition-opacity ease-in-out"
      style={{ opacity: leaving ? 0 : 1, transitionDuration: `${REVEAL_MS}ms`, pointerEvents: leaving ? "none" : undefined }}
    >
      <PulsingChipBackground />
      <main className="relative mx-auto flex min-h-full w-full max-w-[1600px] flex-col px-3 pt-2 pb-10 sm:px-5">
        <h1 role="img" aria-label="felt." className="flex shrink-0 items-center self-start font-normal" style={{ marginLeft: 8 }}>
          <span aria-hidden className="logomark-ink" style={{ fontFamily: '"Noto Music"', fontSize: 48, fontWeight: 400, lineHeight: "40px", marginTop: 4 }}>
            𝆑
          </span>
          <span aria-hidden className="logomark-ink" style={{ fontFamily: '"Noto Music"', fontSize: 32, fontStyle: "italic", fontWeight: 400, lineHeight: "40px", marginLeft: -8 }}>
            elt.
          </span>
        </h1>

        <div className="flex flex-1 flex-col items-center justify-center gap-8">
          <div className="flex flex-col items-center gap-3 text-center">
            <h2 className="font-display text-4xl font-bold leading-tight sm:text-5xl">
              The Singer Songwriter's Notebook
            </h2>
          <p className="type-label text-foreground/80 flex flex-wrap items-center justify-center gap-x-1 gap-y-2 text-center">
            <span>Write</span>
            <TaglineChip label="Lyrics" style={LYRICS_STYLE} />
            <span>and</span>
            <span className="inline-flex items-center whitespace-nowrap">
              <TaglineChip label="Chords" style={CHORDS_STYLE} />
              <span className="ml-0.5">.</span>
            </span>
            <TaglineChip label="Record" style={RECORD_STYLE} />
            <span>and</span>
            <span className="inline-flex items-center whitespace-nowrap">
              <TaglineChip label="Arrange" style={ARRANGE_STYLE} />
              <span className="ml-0.5">.</span>
            </span>
          </p>
          </div>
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
