import { getLineChordsViaSSOT, useSongStore, withHistoryGroup } from "@/store/song";
import { useUIStore, type LineClip } from "@/store/ui";

type Mode = LineClip["mode"];

const section = (id: string) => useSongStore.getState().sections.find((s) => s.id === id);

/** Every selectable line in song order, across sections (chord-overflow rows belong to the line above). */
export function songLines(): { sectionId: string; lineId: string }[] {
  return useSongStore.getState().sections.flatMap((sec) =>
    sec.lines.filter((l) => !l._isChordOverflow).map((l) => ({ sectionId: sec.id, lineId: l.id })),
  );
}

/** The lines from `fromId` to `toId` inclusive, in song order, whichever comes first. */
export function lineRange(fromId: string, toId: string): string[] {
  const all = songLines().map((x) => x.lineId);
  const a = all.indexOf(fromId);
  const b = all.indexOf(toId);
  if (a < 0 || b < 0) return [];
  return all.slice(Math.min(a, b), Math.max(a, b) + 1);
}

/** Selected ids in song order with their sections, so copies and moves keep the song's order. */
function ordered(ids: string[]): { sectionId: string; lineId: string }[] {
  const want = new Set(ids);
  return songLines().filter((x) => want.has(x.lineId));
}

export function copyLines(ids: string[], mode: Mode) {
  const items = ordered(ids).map(({ sectionId, lineId: id }) => {
    const sec = section(sectionId)!;
    const line = sec.lines.find((l) => l.id === id)!;
    const chords = getLineChordsViaSSOT(sec, id)
      .filter((a) => a.slotIndex != null)
      .map((a) => ({ chord: a.chord, slotIndex: a.slotIndex as number }));
    return { text: mode === "chords" ? "" : line.text, chords: mode === "lyrics" ? [] : chords };
  });
  useUIStore.getState().setLineClip({ mode, items });
  if (mode !== "chords") void navigator.clipboard?.writeText(items.map((i) => i.text).join("\n")).catch(() => {});
}

export function deleteLines(ids: string[], mode: Mode) {
  withHistoryGroup(() => {
    const st = useSongStore.getState();
    for (const { sectionId, lineId: id } of ordered(ids)) {
      const sec = section(sectionId);
      const line = sec?.lines.find((l) => l.id === id);
      if (!sec || !line) continue;
      if (mode !== "lyrics") {
        const anchors = getLineChordsViaSSOT(sec, id).map((a) => a.id);
        if (anchors.length) st.removeChordAnchorsBatch(sectionId, id, anchors);
      }
      if (mode === "lyrics") st.setLineText(sectionId, id, "");
      if (mode === "both") {
        if (sec.lines.length > 1) st.removeLine(sectionId, id);
        else st.setLineText(sectionId, id, "");
      }
    }
  });
}

export function cutLines(ids: string[], mode: Mode) {
  copyLines(ids, mode);
  deleteLines(ids, mode);
}

/**
 * Lyrics and both: new lines after `afterLineId`. Chords: laid onto the lines
 * from `afterLineId` down, replacing what those lines had.
 */
export function pasteLines(sectionId: string, afterLineId: string): string[] {
  const clip = useUIStore.getState().lineClip;
  if (!clip || !clip.items.length) return [];
  const st = useSongStore.getState();
  const created: string[] = [];
  withHistoryGroup(() => {
    if (clip.mode === "chords") {
      const lines = section(sectionId)?.lines ?? [];
      const from = Math.max(0, lines.findIndex((l) => l.id === afterLineId));
      clip.items.forEach((item, i) => {
        const target = lines[from + i];
        if (!target) return;
        const sec = section(sectionId)!;
        const old = getLineChordsViaSSOT(sec, target.id).map((a) => a.id);
        if (old.length) useSongStore.getState().removeChordAnchorsBatch(sectionId, target.id, old);
        item.chords.forEach((c) => useSongStore.getState().placeChordInSlot(sectionId, target.id, c.slotIndex, c.chord));
        created.push(target.id);
      });
      return;
    }
    let after = afterLineId;
    for (const item of clip.items) {
      const id = st.addLine(sectionId, after);
      st.setLineText(sectionId, id, item.text);
      if (clip.mode === "both") item.chords.forEach((c) => useSongStore.getState().placeChordInSlot(sectionId, id, c.slotIndex, c.chord));
      created.push(id);
      after = id;
    }
  });
  return created;
}

/** Drops the selected lines into `sectionId` after `afterLineId` (null = top of the section) and ends move mode. */
export function dropSelectedLines(sectionId: string, afterLineId: string | null) {
  const ui = useUIStore.getState();
  const sel = ui.lineSel;
  if (sel) useSongStore.getState().moveLines(sel.ids, sectionId, afterLineId);
  ui.setMovingLines(false);
  ui.setLineSel(null);
}
