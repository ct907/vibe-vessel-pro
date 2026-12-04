import { describe, it, expect, beforeEach } from "vitest";
import { useSongStore } from "@/store/song";
import { useUIStore } from "@/store/ui";
import { copyLines, cutLines, deleteLines, pasteLines, lineRange } from "@/lib/line-clipboard";
import dreamon from "./dreamon-song.json";

const total = () => useSongStore.getState().sections.reduce((n, s) => n + s.chords.length, 0);
const consistent = () => {
  for (const sec of useSongStore.getState().sections) {
    const lyric = sec.chords.filter((c) => c.lyricsPlacement).length;
    expect(sec.lines.reduce((n, l) => n + l.chords.length, 0)).toBe(lyric);
  }
};
const pick = () => {
  const sec = useSongStore.getState().sections.find((s) => s.lines.filter((l) => l.chords.length).length >= 2)!;
  const withChords = sec.lines.filter((l) => l.chords.length).slice(0, 2);
  return { sec, ids: withChords.map((l) => l.id), chordCount: withChords.reduce((n, l) => n + l.chords.length, 0) };
};

describe("typed line clipboard", () => {
  beforeEach(() => {
    useSongStore.getState().loadFromJSON(JSON.parse(JSON.stringify(dreamon)));
    useUIStore.setState({ lineClip: null });
  });

  it("copy both then paste adds new lines with their chords after the target", () => {
    const { sec, ids, chordCount } = pick();
    const before = total();
    copyLines(ids, "both");
    const created = pasteLines(sec.id, ids[1]);
    expect(created).toHaveLength(2);
    const after = useSongStore.getState().sections.find((s) => s.id === sec.id)!;
    const i = after.lines.findIndex((l) => l.id === ids[1]);
    expect(after.lines.slice(i + 1, i + 3).map((l) => l.id)).toEqual(created);
    expect(total()).toBe(before + chordCount);
    consistent();
  });

  it("lyrics only pastes text without chords; chords only pastes onto existing lines", () => {
    const { sec, ids } = pick();
    const before = total();
    copyLines(ids, "lyrics");
    pasteLines(sec.id, ids[1]);
    expect(total()).toBe(before);
    copyLines(ids, "chords");
    const lines = useSongStore.getState().sections.find((s) => s.id === sec.id)!.lines;
    const blank = lines.find((l) => !l.chords.length)!;
    pasteLines(sec.id, blank.id);
    expect(total()).toBeGreaterThan(before);
    consistent();
  });

  it("cut both removes lines and their chords; undo restores them", () => {
    const { sec, ids, chordCount } = pick();
    const before = total();
    cutLines(ids, "both");
    expect(total()).toBe(before - chordCount);
    consistent();
    useSongStore.getState().undo();
    expect(total()).toBe(before);
  });

  it("delete chords only keeps the lyrics", () => {
    const { sec, ids } = pick();
    const texts = ids.map((id) => sec.lines.find((l) => l.id === id)!.text);
    deleteLines(ids, "chords");
    const after = useSongStore.getState().sections.find((s) => s.id === sec.id)!;
    expect(ids.map((id) => after.lines.find((l) => l.id === id)!.text)).toEqual(texts);
    expect(ids.every((id) => after.lines.find((l) => l.id === id)!.chords.length === 0)).toBe(true);
    consistent();
  });

  it("selects, copies and deletes across sections in song order", () => {
    const secs = useSongStore.getState().sections.filter((x) => x.lines.length >= 2);
    const [a, b] = secs;
    const from = a.lines[a.lines.length - 1].id;
    const to = b.lines[0].id;
    const range = lineRange(to, from);
    expect(range[0]).toBe(from);
    expect(range[range.length - 1]).toBe(to);
    copyLines([to, from], "lyrics");
    expect(useUIStore.getState().lineClip!.items.map((i) => i.text)).toEqual([a.lines[a.lines.length - 1].text, b.lines[0].text]);
    deleteLines([from, to], "both");
    const ids = useSongStore.getState().sections.flatMap((x) => x.lines.map((l) => l.id));
    expect(ids).not.toContain(from);
    expect(ids).not.toContain(to);
    consistent();
  });
});
