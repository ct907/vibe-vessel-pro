import { describe, it, expect, beforeEach } from "vitest";
import { useSongStore } from "@/store/song";
import { parseChord } from "@/lib/music/chords";

const names = () => useSongStore.getState().sections[0].chords.map((c) => c.chord.display);

describe("transpose is its own undo step", () => {
  beforeEach(() => {
    useSongStore.getState().resetSong();
    const pattern = useSongStore.getState().progression[0];
    ["C", "Am", "F", "G"].forEach((d, i) =>
      useSongStore.getState().addChordToPatternSlot(pattern.id, parseChord(d)!, i),
    );
  });

  it("undo reverts the transpose and the key, not the last chord", () => {
    const { transposeSong, undo, redo } = useSongStore.getState();
    transposeSong(2);
    expect(names()).toEqual(["D", "Bm", "G", "A"]);
    expect(useSongStore.getState().meta.keyRoot).toBe("D");
    undo();
    expect(names()).toEqual(["C", "Am", "F", "G"]);
    expect(useSongStore.getState().meta.keyRoot).toBe("C");
    redo();
    expect(names()).toEqual(["D", "Bm", "G", "A"]);
    expect(useSongStore.getState().meta.keyRoot).toBe("D");
  });
});
