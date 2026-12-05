import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, fireEvent, screen, within } from "@testing-library/react";
import { DragDropContext } from "@hello-pangea/dnd";
import { LyricsTab } from "@/components/lyrics/LyricsTab";
import { WriteStickyBar } from "@/components/write/WriteStickyBar";
import { ThemeProvider } from "@/hooks/use-theme";
import { useSongStore } from "@/store/song";
import { useUIStore } from "@/store/ui";

vi.mock("@/lib/music/audio", async (orig) => ({
  ...(await orig<typeof import("@/lib/music/audio")>()),
  playChord: vi.fn(async () => {}),
  holdChord: vi.fn(async () => () => {}),
  playProgression: vi.fn(async () => ({ stop: () => {} })),
  stopProgression: vi.fn(),
}));

Element.prototype.scrollIntoView = vi.fn();
globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;

function renderWithChords(...displays: string[]) {
  const song = useSongStore.getState();
  const sec = song.sections[0];
  const line = sec.lines[0];
  const ids = displays.map((display, i) =>
    song.placeChordInSlot(sec.id, line.id, i * 2, { root: display, quality: "maj", display })!.id,
  );
  render(
    <ThemeProvider>
      <DragDropContext onDragEnd={() => {}}>
        <LyricsTab />
      </DragDropContext>
    </ThemeProvider>,
  );
  return ids;
}

const chipButton = (id: string) =>
  document.querySelector(`[data-chip-anchor="${id}"] button`) as HTMLElement;

describe("contextual chord actions", () => {
  beforeEach(() => {
    localStorage.clear();
    useSongStore.getState().resetSong();
    useUIStore.setState({ multiSelectMode: false, chordToolbarOpen: false, toolbarExpanded: false });
  });

  it("the sticky bar only offers Record Voice, Edit and Add", () => {
    render(<WriteStickyBar />);
    const labels = screen.getAllByRole("button").map((b) => b.getAttribute("aria-label"));
    expect(labels).toEqual(["Record voice", "Edit section", "Add section"]);
  });

  it("tapping a chord opens the one chord toolbar, and the focused line offers Edit chord and Spice", () => {
    const [id] = renderWithChords("C", "G");
    expect(screen.queryByRole("toolbar", { name: "Chord actions" })).toBeNull();
    expect(useUIStore.getState().toolbarExpanded).toBe(false);
    fireEvent.click(chipButton(id));
    expect(useUIStore.getState().toolbarExpanded).toBe(true);
    expect(screen.queryByRole("toolbar", { name: "Chord actions" })).toBeNull();
    expect(screen.getByRole("button", { name: "Edit chord" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Spice" })).toBeEnabled();
  });

  it("the focused line's Spice opens its sheet", () => {
    const [id] = renderWithChords("C", "G");
    fireEvent.click(chipButton(id));
    fireEvent.click(screen.getByRole("button", { name: "Spice" }));
    expect(screen.getByText("Add Spice")).toBeInTheDocument();
  });

  it("multi-select from the toolbar counts picked chords, and closing leaves multi-select", () => {
    const [first, second] = renderWithChords("C", "G");
    fireEvent.click(chipButton(first));
    fireEvent.click(screen.getByRole("button", { name: /multi/i }));
    expect(useUIStore.getState().multiSelectMode).toBe(true);
    expect(screen.getByText("1 selected")).toBeInTheDocument();
    fireEvent.click(chipButton(second));
    expect(screen.getByText("2 selected")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /^close/i }));
    expect(useUIStore.getState().toolbarExpanded).toBe(false);
    expect(useUIStore.getState().multiSelectMode).toBe(false);
  });
});
