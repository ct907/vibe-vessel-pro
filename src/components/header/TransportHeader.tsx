import { useEffect, useRef, useState } from "react";
import { nanoid } from "nanoid";
import { useSongStore, patternPlayBeats } from "@/store/song";
import { InspirationModal, InspirationLinkField } from "@/components/header/InspirationModal";
import { MAX_INSPIRATION_ITEMS, SERVICE_LABEL } from "@/lib/inspiration";
import { useUIStore, type TabName, type AppMode } from "@/store/ui";
import { downloadProjectJSON, downloadProjectZip, loadProjectFromFile, type InspirationLink } from "@/store/song";
import {
  commitCurrentSongToRecents,
  listRecent,
  currentSongHasContent,
  openRecentSong,
  restoreRecent,
  removeRecent,
  songDisplayName,
  type RecentProject,
} from "@/lib/recent-projects";
import { RecentProjectsList } from "@/components/common/RecentProjectsList";
import { useDriveStore, saveProject, loadProjectFromDrive, loadLocalVersionIntoSong } from "@/store/drive";
import { listLocalVersions, listCheckpoints, type LocalVersionMeta } from "@/lib/local-versions";
import type { DriveFile } from "@/lib/drive/drive";
import { startRecordingsEngine, stopRecordingsEngine, updateEngineBpm } from "@/lib/audio/recordings-engine";
import { sectionTimeline } from "@/lib/music/timeline";
import { usePlaybackStore } from "@/store/playback";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import {
  Play,
  Square,
  Save,
  Upload,
  Menu,
  Sun,
  Moon,
  Undo2,
  Redo2,
  FileText,
  FilePlus,
  Image as ImageIcon,
  Palette,
  HelpCircle,
  Compass,
  Piano,
  Layers,
  Cloud,
  CloudOff,
  RotateCcw,
  Archive,
  History,
  ChevronLeft,
  ChevronRight,
  Settings,
  SlidersHorizontal,
  Guitar,
  Drum,
} from "lucide-react";
import { Slider } from "@/components/ui/slider";
import { SoundPanelBody } from "@/components/sound/SoundPanel";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Link, useLocation } from "react-router-dom";
import { ensureAudio, startTransport, updateTransport, setTransportBpm, stopTransport } from "@/lib/music/audio";
import { buildArrangement, type ChordRef } from "@/lib/music/arrangement";
import { getAudioContext } from "@/lib/audio/context";
import { toast } from "@/hooks/use-toast";
import { toast as sonnerToast } from "sonner";
import { Switch } from "@/components/ui/switch";
import { useTheme } from "@/hooks/use-theme";
import { useSoundStore } from "@/store/sound";
import { useAppTintStore } from "@/store/appTint";
import { useAppBackgroundStore } from "@/store/appBackground";
import { SectionColorPicker, type SectionColor } from "@/components/section/SectionColorPicker";
import { PatternPicker } from "@/components/bg/PatternPicker";
import { MaskToggle } from "@/components/bg/MaskToggle";
import { ExportLyricsSheet } from "@/components/lyrics/ExportLyricsSheet";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Music2 } from "lucide-react";
import { useIsMobile, useIsDesktop } from "@/hooks/use-mobile";
import { isOverlayRoute } from "@/lib/routes";
import { cn } from "@/lib/utils";
import { useOnboardingStore } from "@/store/onboarding";
import { AnchoredCoachMark, OnboardingCoachMark } from "@/components/onboarding/OnboardingCoachMark";
import { createPortal } from "react-dom";
import { useRecordingsStore, clipEndSec } from "@/store/recordings";
import { useTakesStore } from "@/store/takes";
import { downloadMidi } from "@/lib/export/midi";
import { exportStemsAsZip, type StemExportProgress } from "@/lib/export/wav-stems";

async function convertToWebP(file: File, maxPx = 400): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      const scale = Math.min(1, maxPx / Math.max(img.width, img.height));
      const w = Math.round(img.width * scale);
      const h = Math.round(img.height * scale);
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d")!;
      ctx.drawImage(img, 0, 0, w, h);
      resolve(canvas.toDataURL("image/webp", 0.85));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("load")); };
    img.src = url;
  });
}

const PHOTO_SLOTS = [
  { left: "30%", top: -48, rotate: -7 },
  { left: "46%", top: -58, rotate: 5 },
  { left: "61%", top: -47, rotate: -3 },
] as const;

const DESKTOP_PHOTO_SLOTS = [
  { left: "calc(30% + 240px)", top: -48, rotate: -7 },
  { left: "calc(30% + 390px)", top: -58, rotate: 5 },
  { left: "calc(30% + 540px)", top: -47, rotate: -3 },
] as const;

const TABLET_PHOTO_SLOTS = [
  { left: "calc(30% + 100px)", top: -48, rotate: -7 },
  { left: "calc(30% + 220px)", top: -58, rotate: 5 },
  { left: "calc(30% + 340px)", top: -47, rotate: -3 },
] as const;

// Used once there are more than 3 items. Percent-based so up to 5 tiles stay clear
// of the wordmark and the menu button at every width.
const COMPACT_PHOTO_SLOTS = [
  { left: "26%", top: -48, rotate: -7 },
  { left: "37%", top: -58, rotate: 5 },
  { left: "48%", top: -47, rotate: -3 },
  { left: "59%", top: -55, rotate: 6 },
  { left: "70%", top: -45, rotate: -5 },
] as const;

const COMPACT_MOBILE_PHOTO_SLOTS = [
  { left: "22%", top: -42, rotate: -7 },
  { left: "32.5%", top: -50, rotate: 5 },
  { left: "43%", top: -41, rotate: -3 },
  { left: "53.5%", top: -48, rotate: 6 },
  { left: "64%", top: -40, rotate: -5 },
] as const;

const GALLERY_URLS = [1, 2, 3, 4, 5].map(
  (n) => `https://www.gstatic.com/webp/gallery/${n}.webp`,
);

function InspirationOnboardingModal({
  open,
  onClose,
  onUpload,
  onAddLink,
}: {
  open: boolean;
  onClose: () => void;
  onUpload: () => void;
  onAddLink: (link: InspirationLink) => void;
}) {
  const [sampleUrls, setSampleUrls] = useState<string[]>([]);

  useEffect(() => {
    if (!open) return;
    const shuffled = [...GALLERY_URLS].sort(() => Math.random() - 0.5);
    setSampleUrls(shuffled.slice(0, 3));
  }, [open]);

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Inspiration photos</DialogTitle>
          <DialogDescription>
            Add up to {MAX_INSPIRATION_ITEMS} photos or song links to keep your creative
            vision in focus. They appear as a collage above your workspace while you write.
          </DialogDescription>
        </DialogHeader>

        <div className="relative mt-2" style={{ paddingTop: 64 }}>
          {sampleUrls.map((url, i) => {
            const slot = PHOTO_SLOTS[PHOTO_SLOTS.length - 1 - i] ?? PHOTO_SLOTS[0];
            return (
              <img
                key={i}
                src={url}
                alt=""
                draggable={false}
                style={{
                  position: "absolute",
                  left: slot.left,
                  top: 64 + slot.top,
                  maxWidth: 72,
                  maxHeight: 72,
                  borderRadius: 7,
                  boxShadow: "0 4px 20px rgba(0,0,0,0.28)",
                  transform: `rotate(${slot.rotate}deg)`,
                  zIndex: 1,
                  pointerEvents: "none",
                  userSelect: "none",
                }}
              />
            );
          })}
          <div
            className="noise-texture rounded-xl border border-border/60 w-full relative z-0"
            style={{
              boxShadow: "var(--shadow-paper)",
              background: "color-mix(in oklch, var(--card) 20%, transparent)",
            }}
          >
            <div className="px-3 py-2 flex items-center gap-2">
              <div className="btn-sculpt-amber inline-flex items-center justify-center gap-1 rounded-lg px-3 h-8 font-semibold text-sm shrink-0 pointer-events-none select-none">
                <Play className="h-3 w-3 fill-current" />
                <span>Play</span>
              </div>
              <div className="flex items-center gap-1 ml-auto">
                {[Undo2, Redo2, ImageIcon].map((Icon, k) => (
                  <div key={k} className="btn-sculpt-cream inline-flex items-center justify-center rounded-lg h-8 w-8 pointer-events-none select-none">
                    <Icon className="h-3 w-3" />
                  </div>
                ))}
              </div>
            </div>
            <div className="px-3 pb-2 flex gap-1.5">
              {["Lyrics", "Chords", "Progressions"].map((t) => (
                <div key={t} className="btn-sculpt-cream rounded-lg px-3 h-7 text-xs flex items-center pointer-events-none select-none">
                  {t}
                </div>
              ))}
            </div>
          </div>
        </div>

        <DialogFooter className="flex-col gap-2 sm:flex-col mt-2">
          <button
            type="button"
            className="btn-sculpt-amber inline-flex items-center justify-center gap-2 rounded-lg px-4 h-9 font-semibold text-sm w-full"
            onClick={() => { onClose(); onUpload(); }}
          >
            <ImageIcon className="h-4 w-4" />
            Choose photos
          </button>
          <InspirationLinkField onAdd={onAddLink} />
          <p className="text-xs text-center" style={{ color: "var(--ink-soft)" }}>
            Save your project after adding to preserve your photos and links.
          </p>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

interface Props {
  isPlaying: boolean;
  setIsPlaying: (b: boolean) => void;
  tab: TabName;
  setTab: (t: TabName) => void;
  onTabSelect?: (t: string) => void;
  /** Direction A primary navigation. */
  mode: AppMode;
  onSelectMode: (m: AppMode) => void;
}

const CHIP = "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold bg-[var(--paper-shade)] text-[var(--ink)] hover:bg-accent";

type MenuPage = "root" | "project" | "sound" | "app" | "appearance";

const MENU_PAGES: { page: Exclude<MenuPage, "root">; label: string; hint: string; Icon: typeof Save }[] = [
  { page: "project", label: "Project Settings", hint: "Save, load, export", Icon: Save },
  { page: "sound", label: "Sound", hint: "Volume, instruments, effects", Icon: SlidersHorizontal },
  { page: "app", label: "App Settings", hint: "Help, defaults, explore chords", Icon: Settings },
  { page: "appearance", label: "Appearance", hint: "Dark mode, background, tint", Icon: Palette },
];

export function TransportHeader({ isPlaying, setIsPlaying, tab, setTab, onTabSelect, mode, onSelectMode }: Props) {
  const arrangeView = useUIStore((s) => s.arrangeView);
  const toolbarExpanded = useUIStore((s) => s.toolbarExpanded);
  const setToolbarExpanded = useUIStore((s) => s.setToolbarExpanded);
  const setChordToolbarOpen = useUIStore((s) => s.setChordToolbarOpen);
  const closeChordToolbar = () => {
    if (toolbarExpanded) {
      setToolbarExpanded(false);
      setChordToolbarOpen(false);
    }
  };
  const guardedSetTab = (t: "lyrics" | "chords" | "progressions" | "recordings") => {
    closeChordToolbar();
    if (onTabSelect) onTabSelect(t);
    else setTab(t);
  };
  const {
    meta,
    progression,
    sections,
    suppressCrossTabDeleteWarning,
    setSuppressCrossTabDeleteWarning,
    resetSong,
    undo,
    redo,
    canUndo,
    canRedo,
    inspirationPhotos,
    addInspirationPhoto,
    removeInspirationPhoto,
    setBpm,
  } = useSongStore();
  const setPlayingStore = usePlaybackStore((s) => s.setIsPlaying);
  const setCurrent = usePlaybackStore((s) => s.setCurrent);
  const recUndo = useRecordingsStore((s) => s.undo);
  const recRedo = useRecordingsStore((s) => s.redo);
  const recCanUndo = useRecordingsStore((s) => s.canUndo);
  const recCanRedo = useRecordingsStore((s) => s.canRedo);
  const [fileInputKey, setFileInputKey] = useState(0);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [recentProjectsOpen, setRecentProjectsOpen] = useState(false);
  const [recents, setRecents] = useState<RecentProject[]>([]);
  const driveConfigured = useDriveStore((s) => s.configured);
  const driveOnline = useDriveStore((s) => s.online);
  const driveConnected = useDriveStore((s) => s.connected);
  const driveConnect = useDriveStore((s) => s.connect);
  const driveDisconnect = useDriveStore((s) => s.disconnect);
  const [driveDialogOpen, setDriveDialogOpen] = useState(false);
  const [driveFiles, setDriveFiles] = useState<DriveFile[]>([]);
  const [driveLoading, setDriveLoading] = useState(false);
  const [localVersions, setLocalVersions] = useState<LocalVersionMeta[]>([]);
  const [checkpoints, setCheckpoints] = useState<LocalVersionMeta[]>([]);
  const [hasLocalVersions, setHasLocalVersions] = useState(false);
  const [inspirationModalOpen, setInspirationModalOpen] = useState(false);
  const photoInputRef = useRef<HTMLInputElement>(null);
  const tabsBarRef = useRef<HTMLDivElement>(null);
  const menuBtnRef = useRef<HTMLButtonElement>(null);
  const [galleryOpen, setGalleryOpen] = useState(false);
  const [navOpen, setNavOpen] = useState(false);
  const mix = useSoundStore((st) => st.mix);
  const setMix = useSoundStore((st) => st.setMix);
  const masterVolume = useSoundStore((st) => st.volume);
  const setMasterVolume = useSoundStore((st) => st.setVolume);
  const [menuPage, setMenuPage] = useState<MenuPage>("root");
  useEffect(() => { if (!navOpen) setMenuPage("root"); }, [navOpen]);
  const { theme, toggleTheme } = useTheme();
  const [exportOpen, setExportOpen] = useState(false);
  const [confirmNewSong, setConfirmNewSong] = useState(false);
  const currentName = confirmNewSong && currentSongHasContent() ? songDisplayName(useSongStore.getState().toJSON()) : null;
  const [stemsProgress, setStemsProgress] = useState<StemExportProgress | null>(null);
  const isMobile = useIsMobile();
  const isDesktop = useIsDesktop();
  const appTint = useAppTintStore();
  const appBg = useAppBackgroundStore();
  const onboarding = useOnboardingStore();
  const location = useLocation();
  const stopRequestedRef = useRef(false);
  const playMetaRef = useRef<ChordRef[]>([]);
  const loopBeatsRef = useRef<number | null>(null);

  // Keep the sticky header pinned to the visible viewport top when the on-screen
  // keyboard opens. The viewport meta uses `interactive-widget=resizes-visual`,
  // so only the visual viewport offsets — a plain `position: sticky` header
  // would scroll above the fold. Translate it down by `visualViewport.offsetTop`
  // (same visualViewport pattern WriteStickyBar uses for the bottom bar).
  const [vvOffsetTop, setVvOffsetTop] = useState(0);
  // A landscape tablet with its keyboard up has ~300px of screen: the pinned header would eat it.
  const [vvShort, setVvShort] = useState(false);
  useEffect(() => {
    if (typeof window === "undefined") return;
    const vv = window.visualViewport;
    if (!vv) return;
    const update = () => {
      setVvOffsetTop(vv.offsetTop > 0 ? vv.offsetTop : 0);
      setVvShort(vv.height < 560);
    };
    update();
    vv.addEventListener("resize", update);
    vv.addEventListener("scroll", update);
    return () => {
      vv.removeEventListener("resize", update);
      vv.removeEventListener("scroll", update);
    };
  }, []);

  // On mobile/tablet, retract the header (wordmark + inspiration photos +
  // transport card) when the user scrolls down to free up vertical space for
  // writing, and bring it back on the first upward scroll. Desktop has room
  // to spare, so the header always stays put there. This must keep working
  // with the on-screen keyboard open, so the scroll position is read from
  // `visualViewport.pageTop` (falls back to window.scrollY) — the layout
  // viewport's own scroll position can stay static while the keyboard is up
  // even as the visible content scrolls, since the page uses
  // `interactive-widget=resizes-visual`.
  const [headerHiddenByScroll, setHeaderHiddenByScroll] = useState(false);
  useEffect(() => {
    if (isDesktop) {
      setHeaderHiddenByScroll(false);
      return;
    }
    const SCROLL_DELTA_THRESHOLD = 8;
    const MIN_SCROLL_BEFORE_HIDE = 40;
    const getScrollY = () => window.visualViewport?.pageTop ?? window.scrollY;
    let lastY = getScrollY();
    // Tapping a lyric line retracts the header to make room for writing (a tap
    // only: not the programmatic focus when Write opens, nor a scroll gesture).
    // The keyboard opening and Safari scrolling the field into view cause small
    // upward scrolls that would bring it straight back, so ignore those briefly.
    let keepHiddenUntil = 0;
    const onClick = (e: MouseEvent) => {
      if (!(e.target as HTMLElement | null)?.closest?.("[data-lyric-input]")) return;
      keepHiddenUntil = performance.now() + 900;
      setHeaderHiddenByScroll(true);
    };
    const onScroll = () => {
      const y = getScrollY();
      const dy = y - lastY;
      if (Math.abs(dy) < SCROLL_DELTA_THRESHOLD) return;
      if (dy > 0 && y > MIN_SCROLL_BEFORE_HIDE) setHeaderHiddenByScroll(true);
      else if (dy < 0 && performance.now() >= keepHiddenUntil) setHeaderHiddenByScroll(false);
      lastY = y;
    };
    document.addEventListener("click", onClick, true);
    window.addEventListener("scroll", onScroll, { passive: true });
    window.visualViewport?.addEventListener("scroll", onScroll);
    window.visualViewport?.addEventListener("resize", onScroll);
    return () => {
      document.removeEventListener("click", onClick, true);
      window.removeEventListener("scroll", onScroll);
      window.visualViewport?.removeEventListener("scroll", onScroll);
      window.visualViewport?.removeEventListener("resize", onScroll);
    };
  }, [isDesktop]);

  useEffect(() => () => stopTransport(), []);

  // Space toggles playback unless the writer is typing, a dialog or the Jam
  // keypad has the keyboard, or a control was reached with Tab (Space presses it).
  const togglePlaybackRef = useRef<() => void>(() => {});
  const pathnameRef = useRef(location.pathname);
  pathnameRef.current = location.pathname;
  useEffect(() => {
    // :focus-visible can't tell these apart — any keydown flips it on.
    let tabbed = false;
    const onPointerDown = () => { tabbed = false; };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Tab") tabbed = true;
      if (e.key !== " " || e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      if (isOverlayRoute(pathnameRef.current) || document.querySelector("[data-jam-canvas]")) return;
      const t = e.target as HTMLElement | null;
      if (t?.closest('input, textarea, select, [contenteditable="true"], [role="dialog"], [role="menu"], [role="listbox"]')) return;
      if (tabbed && t?.closest('button, a, [role="button"], [role="tab"], [tabindex]')) return;
      e.preventDefault();
      togglePlaybackRef.current();
    };
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerdown", onPointerDown, true);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", onPointerDown, true);
    };
  }, []);

  // Apply tempo changes to running playback without stopping it.
  useEffect(() => {
    if (!isPlaying) return;
    setTransportBpm(meta.bpm);
    if (loopBeatsRef.current != null) {
      updateEngineBpm(meta.bpm, loopBeatsRef.current);
    }
  }, [meta.bpm, isPlaying]);

  const handlePlay = async (requestedStartAt?: number, fromSec?: number) => {
    stopRequestedRef.current = false;
    await ensureAudio();
    // Defensive: AudioContext may be suspended after autoplay-policy
    // restrictions (Safari, mobile). resume() is idempotent.
    try {
      const ac = getAudioContext();
      if (ac.state === "suspended") await ac.resume();
    } catch { /* ignore */ }
    // An overdub (fromSec) plays from the timeline playhead, not a chord anchor.
    const startFromChordId = fromSec == null ? usePlaybackStore.getState().startFromChordId : null;
    // Playing from a section starts at the section's place on the clock, so audio
    // under it plays from that timecode even when the section has no chords.
    const fromSectionId = fromSec == null && !startFromChordId ? usePlaybackStore.getState().startFromSectionId : null;
    const sectionStartBeat = fromSectionId
      ? sectionTimeline(sections, progression, meta).find((s) => s.sectionId === fromSectionId)?.startBeat
      : undefined;

    // Walk the SSOT (section.chords) directly instead of the legacy
    // pattern.chords mirror. Orphaned placements / empty sections are
    // tolerated so Play always plays whatever chords actually exist.
    const arr = buildArrangement(sections, progression);
    // With the Drums on, the blocks alone are enough to play.
    const drumsOn = useSoundStore.getState().mix.drums.on;
    const built = arr && (arr.chords.length > 0 || drumsOn) ? arr : null;
    const beatSec = 60 / meta.bpm;
    const audioEndBeats = useRecordingsStore.getState().tracks.reduce(
      (m, t) => t.clips.reduce((mm, c) => Math.max(mm, clipEndSec(c) + (t.offsetMs ?? 0) / 1000), m),
      0,
    ) / beatSec;
    if (!built && audioEndBeats <= 0 && fromSec == null) {
      toast({
        title: "Nothing to play yet",
        description: useTakesStore.getState().takes.length > 0
          ? "Takes play from their own play buttons. Open Arrange to put one on a track."
          : "Add some chords or record something first.",
      });
      return;
    }
    const anchorIdx = built && startFromChordId ? built.refs.findIndex((r) => r.patternChordId === startFromChordId) : -1;
    if (startFromChordId && anchorIdx < 0) {
      usePlaybackStore.getState().setStartFromChord(null, null);
    }
    playMetaRef.current = built?.refs ?? [];

    // The recordings loop must hold every clip: whole repeats of the chord loop
    // (so chords stay aligned) or, with no chords, whole bars. An overdub plays
    // straight through instead, so the take lines up with what was heard.
    const progBeats = built?.loopBeats ?? 0;
    const engineLoopBeats = fromSec != null
      ? Math.max(audioEndBeats, fromSec / beatSec) + 600 / beatSec
      : progBeats > 0
        ? progBeats * Math.max(1, Math.ceil(audioEndBeats / progBeats - 1e-9))
        : Math.max(1, Math.ceil(Math.max(audioEndBeats, sectionStartBeat != null ? arr?.loopBeats ?? 0 : 0) / meta.beatsPerBar - 1e-9)) * meta.beatsPerBar;
    loopBeatsRef.current = engineLoopBeats;
    const transportLoop = built ? built.loopBeats : engineLoopBeats;
    // The overdub's playhead, or the start-from chord.
    const fromBeat = fromSec != null
      ? (fromSec / beatSec) % transportLoop
      : anchorIdx >= 0 ? built!.chords[anchorIdx].startBeat
      : sectionStartBeat != null ? sectionStartBeat % transportLoop : 0;
    const firstIdx = anchorIdx >= 0 ? anchorIdx : built ? built.chords.findIndex((c) => c.startBeat >= fromBeat - 1e-9) : -1;

    setIsPlaying(true);
    setPlayingStore(true);
    // Seed the playhead to the first chord immediately so the visual indicator
    // appears even if the first draw callback is delayed.
    setCurrent(built?.refs[sectionStartBeat != null ? firstIdx : Math.max(0, anchorIdx)] ?? null);
    // Chords, click and recordings all start at the SAME AudioContext time.
    // requestedStartAt comes from count-in (pre-calculated beat-1 AC time);
    // fall back to 40 ms from now for a regular press-play.
    const startAt = requestedStartAt ?? getAudioContext().currentTime + 0.04;
    await startTransport({
      arrangement: built,
      loopBeats: transportLoop,
      bpm: meta.bpm,
      startAt,
      fromBeat,
      onChordStart: (idx) => setCurrent(playMetaRef.current[idx] ?? null),
    });
    startRecordingsEngine({
      bpm: meta.bpm,
      loopBeats: engineLoopBeats,
      startAtCtxTime: startAt,
      playheadOffsetSec: fromSec ?? fromBeat * beatSec,
    });
  };

  // Live re-feed: while the loop is running, mirror SSOT edits into the
  // transport. Edits ahead of the playhead are heard straight away; the
  // transport ignores edits that don't change what plays (e.g. lyrics).
  useEffect(() => {
    if (!isPlaying) return;
    const arr = buildArrangement(sections, progression);
    if (!arr || (arr.chords.length === 0 && !useSoundStore.getState().mix.drums.on)) return;
    playMetaRef.current = arr.refs;
    updateTransport(arr, arr.loopBeats);
  }, [sections, progression, isPlaying]);

  const handleStop = () => {
    stopRequestedRef.current = true;
    stopTransport();
    stopRecordingsEngine();
    setIsPlaying(false);
    setPlayingStore(false);
    setCurrent(null);
    usePlaybackStore.getState().setStartFromChord(null, null);
    usePlaybackStore.getState().setStartFromSection(null);
  };
  togglePlaybackRef.current = () => (isPlaying ? handleStop() : void handlePlay());

  useEffect(() => {
    const onReq = () => { handlePlay(); };
    const onReqAt = (e: Event) => {
      const detail = (e as CustomEvent<{ startAtAcTime: number; fromSec?: number }>).detail;
      handlePlay(detail?.startAtAcTime, detail?.fromSec);
    };
    const onStop = () => { handleStop(); };
    window.addEventListener("lovable:request-play", onReq);
    window.addEventListener("lovable:request-play-at", onReqAt);
    window.addEventListener("lovable:request-stop", onStop);
    return () => {
      window.removeEventListener("lovable:request-play", onReq);
      window.removeEventListener("lovable:request-play-at", onReqAt);
      window.removeEventListener("lovable:request-stop", onStop);
    };
    // handlePlay is recreated on every render but reads startFromChordId
    // via getState(), so we only need to re-bind when the SSOT inputs
    // (sections, progression, bpm) change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sections, progression, meta.bpm]);

  const handleLoad = async (file?: File) => {
    if (!file) return;
    try {
      void commitCurrentSongToRecents();
      await loadProjectFromFile(file);
      toast({ title: "Project loaded", description: file.name });
    } catch {
      toast({ title: "Could not load file", description: "Make sure it's a valid .zip or .json project file." });
    }
    setFileInputKey((k) => k + 1);
  };

  const openRecentProjects = () => {
    // Save the live song first so the list shows its latest name and position.
    void commitCurrentSongToRecents().then(listRecent).then(setRecents);
    setRecentProjectsOpen(true);
    setNavOpen(false);
  };

  const handleOpenRecent = (r: RecentProject) => {
    openRecentSong(r);
    setRecentProjectsOpen(false);
    toast({ title: "Project loaded", description: r.name });
  };

  const removeOneRecent = (r: RecentProject) => {
    void removeRecent(r.id).then(listRecent).then(setRecents);
    sonnerToast(`Removed "${r.name}" from recents`, {
      action: { label: "Undo", onClick: () => { void restoreRecent(r).then(listRecent).then(setRecents); } },
    });
  };

  const exportStems = async () => {
    const tracks = useRecordingsStore.getState().tracks;
    if (!tracks.some((t) => t.clips.length > 0)) {
      toast({ title: "No recorded tracks to export" });
      return;
    }
    setNavOpen(false);
    toast({ title: "Rendering stems — this may take a moment…" });
    try {
      await exportStemsAsZip(tracks, useSongStore.getState().meta.title, (p) => setStemsProgress(p));
    } catch {
      toast({ title: "Stem export failed", description: "Check the browser console for details." });
    } finally {
      setStemsProgress(null);
    }
  };

  const exportMidi = () => {
    const st = useSongStore.getState();
    downloadMidi(st.sections, st.progression, st.meta);
    setNavOpen(false);
  };

  const exportBackup = () => {
    void downloadProjectZip(meta.title.replace(/\s+/g, "-").toLowerCase() + ".zip");
    setNavOpen(false);
  };

  const handleSave = async () => {
    try {
      const result = await saveProject();
      if (result.target === "drive") {
        toast({ title: "Saved to Google Drive" });
      } else if (result.reason === "drive-failed") {
        toast({ title: "Saved offline", description: "Couldn't reach Drive — kept a local backup." });
      } else {
        toast({ title: "Saved in this browser", description: `Version ${listLocalVersions().length} of 5 saved in this browser.` });
      }
    } catch {
      toast({ title: "Save failed", description: "Could not save the project." });
    }
  };

  const handleConnectDrive = async () => {
    try {
      await driveConnect();
      toast({ title: "Connected to Google Drive" });
      void refreshDriveFiles();
    } catch {
      toast({ title: "Could not connect to Drive" });
    }
  };

  const refreshDriveFiles = async () => {
    setDriveLoading(true);
    try {
      const { listProjects } = await import("@/lib/drive/drive");
      setDriveFiles(await listProjects());
    } catch {
      setDriveFiles([]);
    } finally {
      setDriveLoading(false);
    }
  };

  const openDriveDialog = () => {
    setLocalVersions(listLocalVersions());
    setCheckpoints(listCheckpoints());
    setDriveDialogOpen(true);
    if (driveConnected) void refreshDriveFiles();
  };

  useEffect(() => {
    if (navOpen) setHasLocalVersions(listLocalVersions().length > 0 || listCheckpoints().length > 0);
  }, [navOpen]);

  const handleOpenDriveFile = async (file: DriveFile) => {
    try {
      void commitCurrentSongToRecents();
      await loadProjectFromDrive(file.id);
      toast({ title: "Project loaded", description: file.name });
      setDriveDialogOpen(false);
    } catch {
      toast({ title: "Could not open from Drive" });
    }
  };

  const handleRestoreVersion = async (v: LocalVersionMeta) => {
    try {
      await loadLocalVersionIntoSong(v);
      toast({ title: "Version restored", description: v.title });
      setDriveDialogOpen(false);
    } catch {
      toast({ title: "Could not restore version" });
    }
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    const remaining = MAX_INSPIRATION_ITEMS - inspirationPhotos.length;
    const toProcess = files.slice(0, Math.max(0, remaining));
    if (files.length > toProcess.length) {
      sonnerToast(`Only ${MAX_INSPIRATION_ITEMS} photos and links fit — added ${toProcess.length}.`);
    }
    const vw = typeof window !== "undefined" ? window.innerWidth : 400;
    const containerW = Math.min(vw - 32, 600);
    for (let i = 0; i < toProcess.length; i++) {
      try {
        const dataUrl = await convertToWebP(toProcess[i]);
        const currentCount = useSongStore.getState().inspirationPhotos.length;
        const x = Math.round(containerW * (0.12 + currentCount * 0.32));
        const y = 4 + (currentCount % 2) * 12;
        addInspirationPhoto({ id: nanoid(), dataUrl, x, y });
      } catch { /* ignore */ }
    }
  };

  return (
    <>
      {/* On mobile/tablet the whole header (wordmark + inspiration photos +
          transport card) retracts on scroll-down and returns on scroll-up to
          free up vertical space. Desktop keeps it always visible. */}
      <div
        data-app-header
        className={cn(!isDesktop && "sticky top-0 z-40 transition-transform duration-200 ease-out")}
        style={
          !isDesktop
            ? { transform: `translateY(${vvOffsetTop}px) translateY(${headerHiddenByScroll ? "-100%" : "0"})` }
            : undefined
        }
      >
      <div
        className="mx-auto mt-2 mb-2 flex w-full max-w-[1600px] items-center justify-between px-3 sm:px-5 rounded-b-xl"
        style={{ background: "color-mix(in oklch, var(--paper) 50%, transparent)" }}
      >
        <div className="flex items-center gap-2">
          <Link
            to="/"
            aria-label="Return to introduction"
            style={{ display: "flex", alignItems: "center", textDecoration: "none", marginLeft: 8 }}
          >
            <span className="logomark-ink" style={{ fontFamily: '"Noto Music"', fontSize: 48, fontWeight: 400, lineHeight: "40px", marginTop: 4 }}>
              𝆑
            </span>
            <span className="logomark-ink" style={{ fontFamily: '"Noto Music"', fontSize: 32, fontStyle: "italic", fontWeight: 400, lineHeight: "40px", marginLeft: -8 }}>
              elt.
            </span>
          </Link>
        </div>
        <div className="flex items-center">
          <button
            type="button"
            onClick={() => {
              if (inspirationPhotos.length > 0) {
                setGalleryOpen(true);
              } else {
                setInspirationModalOpen(true);
              }
            }}
            className="btn-sculpt-cream inline-flex items-center justify-center rounded-lg h-9 w-9"
            aria-label={inspirationPhotos.length > 0 ? "View inspiration photos" : "Add inspiration photo"}
            title={inspirationPhotos.length > 0 ? "View / manage inspiration" : `Add up to ${MAX_INSPIRATION_ITEMS} photos or song links`}
          >
            <ImageIcon className="h-4 w-4" />
          </button>
        </div>
      </div>
      <div
        className={cn("z-40 mx-2 sm:mx-4 mb-2", isDesktop && !vvShort && "sticky top-2")}
        style={isDesktop && !vvShort && vvOffsetTop > 0 ? { transform: `translateY(${vvOffsetTop}px)` } : undefined}
      >
      <div className="relative">
        {/* Static inspiration collage (photos and song links) — positioned behind header card */}
        {inspirationPhotos.map((item, i) => {
          const compact = inspirationPhotos.length > 3;
          const slots = compact
            ? (isMobile ? COMPACT_MOBILE_PHOTO_SLOTS : COMPACT_PHOTO_SLOTS)
            : isMobile ? PHOTO_SLOTS : isDesktop ? DESKTOP_PHOTO_SLOTS : TABLET_PHOTO_SLOTS;
          const slot = slots[slots.length - 1 - i] ?? slots[0];
          const size = compact && isMobile ? "min(64px, 16vw)" : "90px";
          const tile = {
            position: "absolute",
            left: slot.left,
            top: slot.top,
            borderRadius: 8,
            boxShadow: "0 4px 20px rgba(0,0,0,0.28)",
            transform: `rotate(${slot.rotate}deg)`,
            zIndex: 0,
            pointerEvents: "none",
            userSelect: "none",
          } as const;
          return item.kind === "link" ? (
            <div
              key={item.id}
              aria-hidden="true"
              className="flex flex-col gap-1 p-1.5"
              style={{
                ...tile,
                width: size,
                height: `calc(${size} * 0.78)`,
                background: "var(--paper-card)",
                border: "1px solid color-mix(in oklch, var(--ink) 12%, transparent)",
              }}
            >
              <div className="flex items-center gap-1">
                <Music2 className="h-3.5 w-3.5 shrink-0" style={{ color: "var(--primary)" }} />
                {item.label && (
                  <span className="truncate text-[9px] font-semibold uppercase tracking-wide" style={{ color: "var(--ink-soft)" }}>
                    {SERVICE_LABEL[item.service]}
                  </span>
                )}
              </div>
              <span className="line-clamp-2 break-words text-[10px] font-semibold leading-[1.15]" style={{ color: "var(--ink)" }}>
                {item.label || SERVICE_LABEL[item.service]}
              </span>
            </div>
          ) : (
            <img
              key={item.id}
              src={item.dataUrl}
              alt=""
              draggable={false}
              style={{ ...tile, maxWidth: size, maxHeight: size }}
            />
          );
        })}

        {galleryOpen && (
          <InspirationModal
            onClose={() => setGalleryOpen(false)}
            onAddPhotos={() => photoInputRef.current?.click()}
          />
        )}

        <header id="main-header" className="noise-texture rounded-xl border border-border/60 mx-auto w-full max-w-[1600px]" style={{ boxShadow: "var(--shadow-paper)", background: "color-mix(in oklch, var(--card) 20%, transparent)", backdropFilter: "blur(8px) saturate(200%)", WebkitBackdropFilter: "blur(8px) saturate(200%)" }}>
          <div className="mx-auto max-w-6xl px-3 py-2 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between relative z-[1]">
            {/* Row 1: SongNote wordmark + undo/redo + menu */}
            <div className="flex items-center justify-between gap-2 sm:[display:contents]">
              {!isPlaying ? (
                <button
                  onClick={() => handlePlay()}
                  className="btn-sculpt-amber shrink-0 inline-flex items-center justify-center gap-1.5 rounded-lg px-3 h-9 font-semibold text-sm sm:order-1"
                  aria-label="Play"
                >
                  <Play className="h-4 w-4 fill-current" />
                  {!isMobile && <span>Play</span>}
                </button>
              ) : (
                <button
                  onClick={handleStop}
                  className="btn-sculpt-cocoa animate-play-pulse shrink-0 inline-flex items-center justify-center gap-1.5 rounded-lg px-3 h-9 font-semibold text-sm sm:order-1"
                  aria-label="Stop"
                >
                  <Square className="h-4 w-4" />
                  {!isMobile && <span>Stop</span>}
                </button>
              )}

              <div className="flex items-center gap-1.5 shrink-0 sm:order-3">
                <button
                  className="btn-sculpt-cream inline-flex items-center justify-center rounded-lg h-9 w-9 disabled:opacity-30"
                  onClick={() => { if (!undo()) recUndo(); }}
                  disabled={!canUndo() && !recCanUndo()}
                  aria-label="Undo"
                  title="Undo (⌘/Ctrl+Z)"
                >
                  <Undo2 className="h-4 w-4" />
                </button>
                <button
                  className="btn-sculpt-cream inline-flex items-center justify-center rounded-lg h-9 w-9 disabled:opacity-30"
                  onClick={() => { if (!redo()) recRedo(); }}
                  disabled={!canRedo() && !recCanRedo()}
                  aria-label="Redo"
                  title="Redo (⌘/Ctrl+Shift+Z)"
                >
                  <Redo2 className="h-4 w-4" />
                </button>

                <Sheet open={navOpen} onOpenChange={setNavOpen}>
            <SheetTrigger asChild>
              <button ref={menuBtnRef} className="btn-sculpt-cream inline-flex items-center justify-center rounded-lg h-9 w-9" aria-label="Open menu">
                <Menu className="h-4 w-4" />
              </button>
            </SheetTrigger>
            <SheetContent side="right" className="noise-texture-nav w-80 overflow-y-auto" style={{ width: menuPage === "sound" ? "min(100vw, 28rem)" : undefined, maxWidth: menuPage === "sound" ? "none" : undefined, background: theme === "dark" ? "color-mix(in oklch, var(--ink-soft) 60%, white 10%)" : "color-mix(in oklch, var(--ink-soft) 60%, transparent)", backdropFilter: "blur(8px)", WebkitBackdropFilter: "blur(8px)" }}>
              <SheetHeader>
                <div className="flex items-center gap-2">
                  {menuPage !== "root" && (
                    <button
                      type="button"
                      onClick={() => setMenuPage("root")}
                      aria-label="Back to menu"
                      className="btn-sculpt-cream inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </button>
                  )}
                  <SheetTitle className="text-[var(--paper-card)]">
                    {menuPage === "root" ? "Menu" : MENU_PAGES.find((m) => m.page === menuPage)?.label}
                  </SheetTitle>
                </div>
              </SheetHeader>

              {menuPage === "root" && (
                <div className="mt-6 flex flex-col gap-3">
                  {MENU_PAGES.map(({ page, label, Icon }) => (
                    <div key={page} className="rounded-xl border border-border bg-background">
                      <button
                        type="button"
                        onClick={() => setMenuPage(page)}
                        className="flex w-full items-center gap-3 px-3 py-3 text-left"
                      >
                        <Icon className="h-5 w-5 shrink-0" />
                        <span className="min-w-0 flex-1 text-sm font-bold">{label}</span>
                        <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                      </button>
                      <div className="flex flex-wrap items-center gap-2 px-3 pb-3">
                        {page === "project" && (
                          <>
                            <button type="button" className={CHIP} onClick={() => { void handleSave(); setNavOpen(false); }}>
                              <Save className="h-3.5 w-3.5" /> Save
                            </button>
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <button type="button" className={CHIP}><Upload className="h-3.5 w-3.5" /> Load</button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="start">
                                <DropdownMenuItem onClick={() => fileInputRef.current?.click()}>
                                  <Upload className="h-4 w-4" /> From a .zip or .json file
                                </DropdownMenuItem>
                                <DropdownMenuItem onClick={openRecentProjects}>
                                  <History className="h-4 w-4" /> Recent projects
                                </DropdownMenuItem>
                              </DropdownMenuContent>
                            </DropdownMenu>
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <button type="button" className={CHIP}><FileText className="h-3.5 w-3.5" /> Export</button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="start">
                                <DropdownMenuItem onClick={() => { setExportOpen(true); setNavOpen(false); }}>
                                  <FileText className="h-4 w-4" /> Lyrics
                                </DropdownMenuItem>
                                <DropdownMenuItem onClick={exportMidi}>
                                  <Piano className="h-4 w-4" /> MIDI
                                </DropdownMenuItem>
                                <DropdownMenuItem disabled={stemsProgress !== null} onClick={() => void exportStems()}>
                                  <Layers className="h-4 w-4" /> Stems
                                </DropdownMenuItem>
                                <DropdownMenuItem onClick={exportBackup}>
                                  <Archive className="h-4 w-4" /> Backup (.zip)
                                </DropdownMenuItem>
                              </DropdownMenuContent>
                            </DropdownMenu>
                          </>
                        )}
                        {page === "sound" && (
                          <>
                            {(["pad", "bass", "drums"] as const).map((part) => (
                              <button
                                key={part}
                                type="button"
                                aria-pressed={mix[part].on}
                                onClick={() => setMix(part, { on: !mix[part].on })}
                                className={cn(CHIP, mix[part].on && "ring-2 ring-primary")}
                              >
                                {part === "pad" ? <Piano className="h-3.5 w-3.5" /> : part === "bass" ? <Guitar className="h-3.5 w-3.5" /> : <Drum className="h-3.5 w-3.5" />}
                                {part === "pad" ? "Pad" : part === "bass" ? "Bass" : "Drums"}
                              </button>
                            ))}
                            <div className="flex w-full items-center gap-2 pt-1">
                              <span className="text-xs font-semibold text-muted-foreground">Volume</span>
                              <Slider className="flex-1" min={-40} max={6} step={0.5} value={[masterVolume]} onValueChange={([v]) => setMasterVolume(v)} aria-label="Master volume" />
                            </div>
                          </>
                        )}
                        {page === "app" && (
                          <>
                            <Link to="/help" onClick={() => setNavOpen(false)} className={CHIP}><HelpCircle className="h-3.5 w-3.5" /> Help</Link>
                            <Link to="/defaults" onClick={() => setNavOpen(false)} className={CHIP}><RotateCcw className="h-3.5 w-3.5" /> Defaults</Link>
                            <button type="button" className={CHIP} onClick={() => { guardedSetTab("chords"); setNavOpen(false); }}>
                              <Compass className="h-3.5 w-3.5" /> Explore Chords
                            </button>
                          </>
                        )}
                        {page === "appearance" && (
                          <>
                            <button type="button" aria-pressed={theme === "dark"} onClick={toggleTheme} className={cn(CHIP, theme === "dark" && "ring-2 ring-primary")}>
                              {theme === "dark" ? <Moon className="h-3.5 w-3.5" /> : <Sun className="h-3.5 w-3.5" />} Dark mode
                            </button>
                            <span className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[var(--paper-shade)] px-2.5 text-xs font-semibold text-[var(--ink)]">
                              Tint
                              <SectionColorPicker value={appTint.tint} onChange={(c) => appTint.setTint(c as SectionColor | null)} />
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {menuPage === "sound" && (
                <div className="mt-5 rounded-xl p-3 text-foreground" style={{ background: "var(--paper-card)" }}>
                  <SoundPanelBody embedded />
                </div>
              )}

              {/* Project Settings */}
              {menuPage === "project" && (
              <div className="mt-6">
                <div className="rounded-md border border-border p-3 flex flex-col gap-3">
                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      className="flex-1 justify-start gap-2 border-0 whitespace-normal h-auto min-h-10 text-left"
                      style={{ background: "var(--primary-strong)", color: "var(--primary-foreground)" }}
                      onClick={() => { void handleSave(); setNavOpen(false); }}
                    >
                      <Save className="h-4 w-4" /> Save
                    </Button>
                    <input
                      ref={fileInputRef}
                      key={fileInputKey}
                      type="file"
                      accept=".zip,application/zip,application/json,.json"
                      className="hidden"
                      onChange={(e) => { handleLoad(e.target.files?.[0]); setNavOpen(false); }}
                    />
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <button
                          type="button"
                          className="flex-1 inline-flex items-center gap-2 whitespace-normal rounded-md text-sm font-medium ring-offset-background transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0 bg-background hover:bg-accent hover:text-accent-foreground h-auto min-h-12 px-4 py-2 w-full justify-between border-0"
                        >
                          <Upload className="h-4 w-4" /> Load
                        </button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="start">
                        <DropdownMenuItem onClick={() => fileInputRef.current?.click()}>
                          <Upload className="h-4 w-4" /> From a .zip or .json file
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={openRecentProjects}>
                          <History className="h-4 w-4" /> Recent projects
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                  <Button
                    variant="outline"
                    className="justify-start gap-2 border-0"
                    style={{ background: "var(--accent)", color: "var(--accent-foreground)" }}
                    onClick={openRecentProjects}
                  >
                    <History className="h-4 w-4" /> Recent projects
                  </Button>
                  {(driveConfigured || hasLocalVersions) && (
                    <div className="flex items-center gap-2">
                      <Button
                        variant="outline"
                        className="flex-1 justify-start gap-2 border-0"
                        style={{ background: "var(--accent)", color: "var(--accent-foreground)" }}
                        onClick={openDriveDialog}
                      >
                        {driveConnected ? <Cloud className="h-4 w-4" /> : <CloudOff className="h-4 w-4" />}
                        {driveConfigured ? (driveConnected ? "Google Drive" : "Connect Drive") : "Saved versions"}
                      </Button>
                      {driveConfigured && (
                        <span className="text-xs text-[var(--ink-soft)] whitespace-nowrap">
                          {!driveOnline ? "Offline" : driveConnected ? "Synced" : "Online"}
                        </span>
                      )}
                    </div>
                  )}
                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      className="flex-1 justify-start border-0 whitespace-normal h-auto min-h-10 text-left"
                      style={{ background: "var(--primary-inset)", color: "var(--primary-foreground)" }}
                      onClick={() => { setConfirmNewSong(true); setNavOpen(false); }}
                    >
                      <FilePlus className="h-4 w-4" /> New
                    </Button>
                    <Button
                      variant="outline"
                      className="flex-1 justify-start border-0 whitespace-normal h-auto min-h-10 text-left"
                      style={{ background: "var(--accent)", color: "var(--accent-foreground)" }}
                      onClick={() => { setExportOpen(true); setNavOpen(false); }}
                    >
                      <FileText className="h-4 w-4" /> Export Lyrics
                    </Button>
                  </div>
                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      className="flex-1 justify-start border-0 whitespace-normal h-auto min-h-10 text-left"
                      style={{ background: "var(--accent)", color: "var(--accent-foreground)" }}
                      onClick={() => {
                        const s = useSongStore.getState();
                        downloadMidi(s.sections, s.progression, s.meta);
                        setNavOpen(false);
                      }}
                    >
                      <Piano className="h-4 w-4" /> Export MIDI
                    </Button>
                    <Button
                      variant="outline"
                      className="flex-1 justify-start border-0 whitespace-normal h-auto min-h-10 text-left"
                      disabled={stemsProgress !== null}
                      style={{ background: "var(--accent)", color: "var(--accent-foreground)" }}
                      onClick={exportStems}
                    >
                      <Layers className="h-4 w-4" />
                      {stemsProgress
                        ? `${stemsProgress.label} (${stemsProgress.current}/${stemsProgress.total})`
                        : "Export Stems"}
                    </Button>
                  </div>
                  <Button
                    variant="outline"
                    className="justify-start border-0 whitespace-normal h-auto min-h-10 text-left"
                    style={{ background: "var(--accent)", color: "var(--accent-foreground)" }}
                    title="Download a full project file (lyrics, chords + audio) to keep outside the browser, in case its cache is wiped."
                    onClick={() => {
                      void downloadProjectZip(meta.title.replace(/\s+/g, "-").toLowerCase() + ".zip");
                      setNavOpen(false);
                    }}
                  >
                    <Archive className="h-4 w-4" /> Export Backup (.zip)
                  </Button>
                </div>
              </div>

              )}

              {/* App Settings */}
              {menuPage === "app" && (
              <div className="mt-6">
                <div className="rounded-md border border-border p-3 flex flex-col gap-3">
                  <Link
                    to="/help"
                    onClick={() => setNavOpen(false)}
                    className="inline-flex items-center gap-2 h-9 rounded-md border border-border bg-background px-3 text-sm font-medium hover:bg-accent"
                  >
                    <HelpCircle className="h-4 w-4" /> Help & User Manual
                    <ChevronRight className="ml-auto h-4 w-4 text-muted-foreground" />
                  </Link>
                  <Link
                    to="/defaults"
                    onClick={() => setNavOpen(false)}
                    className="inline-flex items-center gap-2 h-9 rounded-md border border-border bg-background px-3 text-sm font-medium hover:bg-accent"
                  >
                    <RotateCcw className="h-4 w-4" /> Defaults
                    <ChevronRight className="ml-auto h-4 w-4 text-muted-foreground" />
                  </Link>
                  <Button
                    variant="outline"
                    className="justify-start border border-border"
                    onClick={() => { guardedSetTab("chords"); setNavOpen(false); }}
                  >
                    <Compass className="h-4 w-4" /> Explore Chords
                    <ChevronRight className="ml-auto h-4 w-4 text-muted-foreground" />
                  </Button>
                  {suppressCrossTabDeleteWarning && (
                    <Button
                      variant="outline"
                      className="justify-start border border-border"
                      onClick={() => { setSuppressCrossTabDeleteWarning(false); toast({ title: "Delete warnings re-enabled" }); setNavOpen(false); }}
                    >
                      Reset delete warnings
                    </Button>
                  )}
                  <Button
                    variant="outline"
                    className="justify-start border border-border"
                    onClick={() => {
                      if (onboarding.enabled) {
                        onboarding.disable();
                        toast({ title: "Tutorial disabled" });
                      } else {
                        onboarding.enable();
                        toast({ title: "Tutorial enabled" });
                      }
                    }}
                  >
                    {onboarding.enabled ? "Turn off Tutorial" : "Turn on Tutorial"}
                  </Button>
                </div>
              </div>

              )}

              {menuPage === "appearance" && (
              <div className="mt-6">
                <div className="rounded-md border border-border p-3 flex flex-col gap-3">
                  <div className="flex items-center justify-between rounded-md border border-border bg-background px-3 h-9">
                    <div className="flex items-center gap-2 text-sm font-medium">
                      {theme === "dark" ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
                      Dark mode
                    </div>
                    <Switch checked={theme === "dark"} onCheckedChange={toggleTheme} aria-label="Toggle dark mode" />
                  </div>
                  <div className="flex items-center justify-between rounded-md border border-border bg-background px-3 py-2">
                    <PatternPicker value={appBg.pattern} onChange={appBg.setPattern} />
                  </div>
                  <div className="flex items-center justify-between rounded-md border border-border bg-background px-3 h-9">
                    <MaskToggle value={appBg.mask} onChange={appBg.setMask} />
                  </div>
                  <div className="flex items-center justify-between rounded-md border border-border bg-background px-3 h-9">
                    <div className="flex items-center gap-2 text-sm font-medium text-[var(--ink)]">
                      <Palette className="h-4 w-4" />
                      Background Tint
                    </div>
                    <SectionColorPicker
                      value={appTint.tint}
                      onChange={(c) => appTint.setTint(c as SectionColor | null)}
                    />
                  </div>
                </div>
              </div>
              )}
            </SheetContent>
          </Sheet>
              </div>
        </div>

        {/* Row 2: Tabs */}
        <div className="flex items-center justify-center gap-3 sm:order-2 sm:justify-start">

          {/* Tabs bar — recessed well with cocoa active pill */}
          <div className="relative" ref={tabsBarRef}>
            <div
              className="inline-flex items-center gap-1"
              style={{
                padding: "7px 5px 7px",
                background: "var(--paper-shade)",
                borderRadius: 10,
                boxShadow: "var(--shadow-recess)",
              }}
            >
              {(["lyrics", "chords", "record"] as const).map((m) => {
                const isOnboardingPhase0 = onboarding.enabled && onboarding.globalPhase === 0;
                const onChordsOverlay = tab === "chords" || tab === "voicekey";
                const current = mode === "write" ? "lyrics" : arrangeView === "track" ? "record" : "chords";
                const active = !isOnboardingPhase0 && !onChordsOverlay && current === m;
                const LABEL = { lyrics: "Lyrics", chords: "Sounds", record: "Record" };
                return (
                  <button
                    key={m}
                    onClick={() => {
                      closeChordToolbar();
                      if (m !== "lyrics") useUIStore.getState().setArrangeView(m === "record" ? "track" : "chords");
                      onSelectMode(m === "lyrics" ? "write" : "arrange");
                    }}
                    style={{
                      padding: "7px 12px",
                      border: 0,
                      borderRadius: 7.6,
                      cursor: "pointer",
                      fontFamily: "var(--font-body, 'Nunito', sans-serif)",
                      fontWeight: 700,
                      fontSize: "var(--type-label)",
                      background: active ? "var(--cocoa)" : "transparent",
                      color: active ? "var(--cocoa-foreground)" : "var(--ink-soft)",
                      boxShadow: active ? "var(--shadow-sculpt-cocoa-rest)" : "none",
                      marginTop: active ? -2 : 0,
                      marginBottom: active ? 2 : 0,
                      transition: "all 120ms cubic-bezier(0.22,0.61,0.36,1)",
                    }}
                  >
                    {LABEL[m]}
                  </button>
                );
              })}
            </div>

            {onboarding.enabled && onboarding.globalPhase === 0 && onboarding.dismissedKey !== "phase-0" && location.pathname !== '/' && (
              <AnchoredCoachMark
                anchorRef={tabsBarRef}
                step="1/13"
                message={`Write lyrics or build progressions? ${isDesktop ? "Click" : "Tap"} a tab to begin`}
                arrowSide="top"
                onDismiss={() => onboarding.dismissCoachMark("phase-0")}
              />
            )}
          </div>
        </div>
      </div>
        </header>
        <InspirationOnboardingModal
          open={inspirationModalOpen}
          onClose={() => setInspirationModalOpen(false)}
          onUpload={() => photoInputRef.current?.click()}
          onAddLink={(link) => {
            addInspirationPhoto(link);
            setInspirationModalOpen(false);
            setGalleryOpen(true);
          }}
        />
        <input
          ref={photoInputRef}
          type="file"
          accept="image/*"
          multiple
          className="hidden"
          onChange={handlePhotoUpload}
        />
      </div>
    </div>
    </div>
    <ExportLyricsSheet open={exportOpen} onOpenChange={setExportOpen} />

    {/* Shared feature tour — runs once after the first branch's content steps,
        pointing at Sound in the Chords view, then the menu for Voice Key and export/Drive. */}
    {onboarding.enabled && onboarding.globalPhase === 2 && onboarding.featureStep > 0 && location.pathname !== "/" && (
      <>
        {onboarding.featureStep === 1 && onboarding.dismissedKey !== "feature-1" && (
          <AnchoredCoachMark
            anchorRef={tabsBarRef}
            gap={12}
            step="10/13"
            message="Shape your instrument with Sound, at the top of the Sounds view."
            arrowSide="top"
            actionLabel="Next"
            onAction={() => onboarding.setFeatureStep(2)}
            onDismiss={() => onboarding.dismissCoachMark("feature-1")}
          />
        )}
        {onboarding.featureStep === 2 && onboarding.dismissedKey !== "feature-2" && (
          <AnchoredCoachMark
            anchorRef={menuBtnRef}
            gap={12}
            step="11/13"
            message="Match your range with Voice Key — it's under Explore Chords."
            arrowSide="top"
            actionLabel="Next"
            onAction={() => onboarding.setFeatureStep(3)}
            onDismiss={() => onboarding.dismissCoachMark("feature-2")}
          />
        )}
        {onboarding.featureStep === 3 && onboarding.dismissedKey !== "feature-3" && (
          <AnchoredCoachMark
            anchorRef={menuBtnRef}
            gap={12}
            step="12/13"
            message="Save to Google Drive or export MIDI & stems from the menu."
            arrowSide="top"
            actionLabel="Next"
            onAction={() => onboarding.setFeatureStep(4)}
            onDismiss={() => onboarding.dismissCoachMark("feature-3")}
          />
        )}
        {onboarding.featureStep === 4 && onboarding.dismissedKey !== "feature-4" && createPortal(
          <div
            className="pointer-events-auto"
            style={{ position: "fixed", top: "50%", left: "50%", transform: "translate(-50%, -50%)", zIndex: 9999 }}
          >
            <OnboardingCoachMark
              step="13/13"
              message={
                mode === "write"
                  ? `That's the tour! ${isDesktop ? "Click" : "Tap"} Arrange to explore the other side.`
                  : `That's the tour! ${isDesktop ? "Click" : "Tap"} Chords or Record to explore the other views.`
              }
              actionLabel="Finish"
              onAction={() => {
                onboarding.setFeatureStep(0);
                onboarding.markFeatureDone();
                if (mode === "write") {
                  onboarding.setLyricsStep(6);
                  onboarding.setProgressionsStep(1);
                } else {
                  onboarding.setProgressionsStep(6);
                  onboarding.setLyricsStep(1);
                }
                onboarding.dismissNewSongPrompt();
              }}
              onDismiss={() => onboarding.dismissCoachMark("feature-4")}
            />
          </div>,
          document.body,
        )}
      </>
    )}
    <AlertDialog open={confirmNewSong} onOpenChange={setConfirmNewSong}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Start a new song?</AlertDialogTitle>
          <AlertDialogDescription>
            {currentName
              ? `"${currentName}" and its recordings stay in Recent projects, so you can come back to it.`
              : "You'll start from a blank page."}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction
            onClick={() => {
              void commitCurrentSongToRecents();
              resetSong();
              useTakesStore.getState().clear();
              useRecordingsStore.getState().clear();
              onboarding.resetForNewSong();
              onboarding.incrementNewSong();
              setConfirmNewSong(false);
              toast({ title: "New song started" });
            }}
          >
            Start new song
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>

    <Dialog open={recentProjectsOpen} onOpenChange={setRecentProjectsOpen}>
      <DialogContent className="max-h-[80vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Recent Projects</DialogTitle>
          <DialogDescription>
            Songs saved in this browser, with their recordings. To move one to another device,
            use Export Backup (.zip).
          </DialogDescription>
        </DialogHeader>
        <RecentProjectsList songs={recents} onOpen={handleOpenRecent} onRemove={removeOneRecent} limit={50} />
      </DialogContent>
    </Dialog>


    <Dialog open={driveDialogOpen} onOpenChange={setDriveDialogOpen}>
      <DialogContent className="max-h-[80vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{driveConfigured ? "Google Drive" : "Saved versions"}</DialogTitle>
          <DialogDescription>
            {!driveConfigured
              ? "Restore a version saved in this browser. To keep a file outside the browser, use Export → Export Backup (.zip)."
              : driveConnected
              ? "Open a project from your Drive, or restore a version saved in this browser."
              : "Connect your Google Drive to save and open projects across devices."}
          </DialogDescription>
        </DialogHeader>

        {driveConfigured && !driveConnected ? (
          <Button
            className="w-full justify-center gap-2"
            disabled={!driveOnline}
            onClick={() => void handleConnectDrive()}
          >
            <Cloud className="h-4 w-4" /> {driveOnline ? "Connect Google Drive" : "Offline — connect when online"}
          </Button>
        ) : driveConfigured && driveConnected ? (
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium">Your Drive projects</span>
              <Button variant="ghost" size="sm" onClick={() => void refreshDriveFiles()} disabled={driveLoading}>
                <RotateCcw className="h-3.5 w-3.5" /> Refresh
              </Button>
            </div>
            {driveLoading ? (
              <p className="text-sm text-[var(--ink-soft)] py-2">Loading…</p>
            ) : driveFiles.length === 0 ? (
              <p className="text-sm text-[var(--ink-soft)] py-2">No projects saved to Drive yet.</p>
            ) : (
              <ul className="flex flex-col gap-1">
                {driveFiles.map((f) => (
                  <li key={f.id}>
                    <button
                      className="w-full text-left rounded-md px-3 py-2 hover:bg-accent flex items-center justify-between gap-2"
                      onClick={() => void handleOpenDriveFile(f)}
                    >
                      <span className="truncate">{f.name}</span>
                      <span className="text-xs text-[var(--ink-soft)] whitespace-nowrap">
                        {new Date(f.modifiedTime).toLocaleDateString()}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <Button variant="ghost" size="sm" className="self-start" onClick={driveDisconnect}>
              <CloudOff className="h-3.5 w-3.5" /> Disconnect
            </Button>
          </div>
        ) : null}

        {localVersions.length > 0 && (
          <div className="flex flex-col gap-2 border-t border-border pt-3">
            <span className="text-sm font-medium">Saved versions</span>
            <ul className="flex flex-col gap-1">
              {localVersions.map((v) => (
                <li key={`${v.kind}:${v.slot}`}>
                  <button
                    className="w-full text-left rounded-md px-3 py-2 hover:bg-accent flex items-center justify-between gap-2"
                    onClick={() => void handleRestoreVersion(v)}
                  >
                    <span className="truncate">{v.title}</span>
                    <span className="text-xs text-[var(--ink-soft)] whitespace-nowrap">
                      {new Date(v.savedAt).toLocaleString()}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}

        {checkpoints.length > 0 && (
          <div className="flex flex-col gap-2 border-t border-border pt-3">
            <span className="text-sm font-medium">Auto-saved checkpoints</span>
            <ul className="flex flex-col gap-1">
              {checkpoints.map((v) => (
                <li key={`${v.kind}:${v.slot}`}>
                  <button
                    className="w-full text-left rounded-md px-3 py-2 hover:bg-accent flex items-center justify-between gap-2"
                    onClick={() => void handleRestoreVersion(v)}
                  >
                    <span className="truncate">{v.title}</span>
                    <span className="text-xs text-[var(--ink-soft)] whitespace-nowrap">
                      {new Date(v.savedAt).toLocaleString()}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}

        <DialogFooter>
          <p className="text-xs text-[var(--ink-soft)]">
            These versions live in this browser. To keep a file you can move or re-import, use Export → Export Backup (.zip) in the menu.
          </p>
        </DialogFooter>
      </DialogContent>
    </Dialog>
    </>
  );
}
