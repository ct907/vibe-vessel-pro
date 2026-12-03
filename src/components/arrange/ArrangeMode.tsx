import { useEffect, useRef, useState } from "react";
import { ListMusic } from "lucide-react";
import { ProgressionsTab } from "@/components/progressions/ProgressionsTab";
import { useUIStore, type TabName } from "@/store/ui";
import { useSongStore } from "@/store/song";
import { useRecordingsStore, addTakeCopyAsClip } from "@/store/recordings";
import { useTakesStore } from "@/store/takes";
import { useOnboardingStore } from "@/store/onboarding";
import { AnchoredCoachMark } from "@/components/onboarding/OnboardingCoachMark";
import { EmptyTapCard } from "@/components/common/EmptyTapCard";
import { WriteStickyBar } from "@/components/write/WriteStickyBar";
import { useIsDesktop } from "@/hooks/use-mobile";
import { RecordingsStrip } from "@/components/write/RecordingsStrip";
import { TrackTimeline } from "./TrackTimeline";

interface Props {
  sortMode: boolean;
  onSwitchTab: (t: TabName) => void;
  showOnboarding: boolean;
}

/**
 * Arrange mode (Refine) — a single page mirroring Write: the multitrack
 * timeline (shown once there is audio or Record Voice is pressed; recording
 * lands on the first track) beside a card-gated chord-progression editor.
 */
export function ArrangeMode({ sortMode, onSwitchTab, showOnboarding }: Props) {
  const tracksEmpty = useRecordingsStore((s) => s.tracks.length === 0);
  const addTrack = useRecordingsStore((s) => s.addTrack);
  const recordToFirstTrack = useRecordingsStore((s) => s.recordToFirstTrack);
  const progressionsEmpty = useSongStore((s) => s.sections.every((sec) => sec.chords.length === 0));
  const hasTakes = useTakesStore((s) => s.takes.length > 0);

  const [trackRevealed, setTrackRevealed] = useState(false);
  const [chordsRevealed, setChordsRevealed] = useState(false);
  const isDesktop = useIsDesktop();
  const tapVerb = isDesktop ? "Click" : "Tap";

  // Once a recording exists, give the user a track with their starred (or
  // latest) take already on it, so Play has something to play and the next
  // track can be recorded against it.
  const autoAdded = useRef(false);
  useEffect(() => {
    if (hasTakes && tracksEmpty && !autoAdded.current) {
      autoAdded.current = true;
      const trackId = addTrack();
      const takes = useTakesStore.getState().takes;
      const take = takes.find((t) => t.best) ?? takes[0];
      if (trackId && take) void addTakeCopyAsClip(trackId, take, 0);
    }
  }, [hasTakes, tracksEmpty, addTrack]);

  const view = useUIStore((s) => s.arrangeView);
  const showTrack = view === "track";
  const showChords = view === "chords" && (!progressionsEmpty || chordsRevealed);

  const onboarding = useOnboardingStore();
  const canCoach = onboarding.enabled && showOnboarding && onboarding.globalPhase === 2;
  const recordButtonRef = useRef<HTMLButtonElement | null>(null);
  const timelineRef = useRef<HTMLDivElement | null>(null);
  const chordsCardRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (canCoach && onboarding.captureStep === 1 && showTrack) onboarding.setCaptureStep(2);
  }, [canCoach, onboarding, showTrack]);

  // Revealing the progression editor ends the capture phase and hands the tour
  // to the progression steps inside ProgressionsTab.
  const revealChordsForTour = () => {
    if (canCoach && onboarding.captureStep !== 0) {
      onboarding.setCaptureStep(0);
      onboarding.setProgressionsStep(1);
    }
  };

  return (
    <div className="flex flex-col gap-4 md:grid md:grid-cols-5 md:items-start md:gap-6">
      {view === "track" && (
        <div className="md:col-span-3 md:col-start-2 min-w-0" ref={timelineRef}>
          {hasTakes && <div className="mb-4"><RecordingsStrip /></div>}
          <TrackTimeline />
        </div>
      )}

      {view === "chords" && <div className="md:col-span-3 md:col-start-2 min-w-0">
        {showChords ? (
          <ProgressionsTab sortMode={sortMode} onSwitchTab={onSwitchTab} showOnboarding={showOnboarding} />
        ) : (
          <EmptyTapCard
            anchorRef={chordsCardRef}
            icon={<ListMusic className="h-7 w-7" strokeWidth={1.75} />}
            label="Add Chords"
            onClick={() => { setChordsRevealed(true); revealChordsForTour(); }}
          />
        )}
      </div>}

      <WriteStickyBar
        recordButtonRef={recordButtonRef}
        onRecordStart={() => setTrackRevealed(true)}
        onRecordComplete={recordToFirstTrack}
        onEditorAction={() => { setChordsRevealed(true); revealChordsForTour(); }}
      />

      {canCoach && onboarding.captureStep === 1 && !showTrack && onboarding.dismissedKey !== "capture-1" && (
        <AnchoredCoachMark
          anchorRef={recordButtonRef}
          anchorEdge="top"
          step="3/13"
          message={`${tapVerb} Record Voice to lay your first take on the timeline.`}
          arrowSide="bottom"
          onDismiss={() => onboarding.dismissCoachMark("capture-1")}
        />
      )}
      {canCoach && onboarding.captureStep === 2 && onboarding.dismissedKey !== "capture-2" && (
        <AnchoredCoachMark
          anchorRef={timelineRef}
          step="4/13"
          message="Your take lands on the timeline — drag it to arrange your tracks."
          arrowSide="top"
          actionLabel="Next"
          onAction={() => onboarding.setCaptureStep(3)}
          onDismiss={() => onboarding.dismissCoachMark("capture-2")}
        />
      )}
      {canCoach && onboarding.captureStep === 3 && !showChords && onboarding.dismissedKey !== "capture-3" && (
        <AnchoredCoachMark
          anchorRef={chordsCardRef}
          step="5/13"
          message={`${tapVerb} Add Chords to open the progression editor.`}
          arrowSide="top"
          onDismiss={() => onboarding.dismissCoachMark("capture-3")}
        />
      )}
    </div>
  );
}
