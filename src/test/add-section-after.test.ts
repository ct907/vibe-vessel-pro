import { describe, it, expect, beforeEach } from "vitest";
import { useSongStore } from "@/store/song";

describe("addSection after a given section", () => {
  beforeEach(() => useSongStore.getState().resetSong());

  it("inserts after the given section, with its block, and appends when there is none", () => {
    const st = useSongStore.getState();
    const first = st.sections[0].id;
    const chorus = st.addSection("chorus");
    const bridge = useSongStore.getState().addSection("bridge", undefined, first);
    const s = useSongStore.getState();
    expect(s.sections.map((x) => x.id)).toEqual([first, bridge, chorus]);
    expect(s.progression.map((p) => p.sectionId)).toEqual([first, bridge, chorus]);
    const last = useSongStore.getState().addSection("verse", undefined, "missing-id");
    expect(useSongStore.getState().sections.at(-1)!.id).toBe(last);
  });
});
