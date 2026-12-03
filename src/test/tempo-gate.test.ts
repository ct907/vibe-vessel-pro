import { describe, it, expect, beforeEach } from "vitest";
import dreamon from "./dreamon-song.json";
import { useSongStore, isTempoSet } from "@/store/song";
import { ensureTempo } from "@/components/common/TempoGateDialog";

describe("tempo gate", () => {
  beforeEach(() => useSongStore.getState().resetSong());

  it("a new song has no tempo set until the user sets one", () => {
    expect(isTempoSet(useSongStore.getState().meta)).toBe(false);
    useSongStore.getState().setBpm(100);
    expect(isTempoSet(useSongStore.getState().meta)).toBe(true);
  });

  it("older saves count as having a tempo", () => {
    useSongStore.getState().loadFromJSON(JSON.parse(JSON.stringify(dreamon)));
    expect(isTempoSet(useSongStore.getState().meta)).toBe(true);
  });

  it("ensureTempo resolves immediately once the tempo is set", async () => {
    useSongStore.getState().setBpm(100);
    await expect(ensureTempo()).resolves.toBe(true);
  });
});
