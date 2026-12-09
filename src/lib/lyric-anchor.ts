/**
 * Where chords sit over a lyric line: a character offset into its text, snapped to word starts.
 * Two extra stops: LEAD_IN (before the first word) and `text.length` (after the last word).
 */

export const LEAD_IN = -1;

export function wordStarts(text: string): number[] {
  return Array.from(text.matchAll(/\S+/g), (m) => m.index ?? 0);
}

/** Every place a chord can sit: before the first word, each word start, after the last word. Empty when there are no words. */
export function anchorStops(text: string): number[] {
  const starts = wordStarts(text);
  return starts.length ? [LEAD_IN, ...starts, text.length] : [];
}

/** Next (dir 1) or previous (dir -1) stop after `pos`, or null at the ends. */
export function stepStop(text: string, pos: number, dir: -1 | 1): number | null {
  const stops = anchorStops(text);
  const next = dir === 1 ? stops.find((s) => s > pos) : [...stops].reverse().find((s) => s < pos);
  return next ?? null;
}

/**
 * One arrow press for a chord: where it goes and which side of any chord already there.
 * A neighbour in the way is swapped with (so each press changes the order by one);
 * otherwise the chord steps to the next stop. Null at the line's edge.
 */
export function planStep(
  text: string,
  ids: string[],
  stored: Record<string, number> | undefined,
  id: string,
  dir: -1 | 1,
): { pos: number; side: -1 | 1 } | null {
  const positions = resolveTextPositions(text, ids, stored);
  const k = ids.indexOf(id);
  if (k < 0) return null;
  const to = stepStop(text, positions[k], dir);
  const neighbour = positions[k + dir];
  if (neighbour !== undefined && (to === null || (dir === -1 ? neighbour >= to : neighbour <= to))) {
    return { pos: neighbour, side: dir };
  }
  return to === null ? null : { pos: to, side: dir };
}

/**
 * Text position for each chord, in the order given (left to right on the line).
 * A chord with no stored position spreads over the words by rank. Order never goes backwards.
 */
export function resolveTextPositions(text: string, ids: string[], stored: Record<string, number> | undefined): number[] {
  const starts = wordStarts(text);
  const min = starts.length ? LEAD_IN : 0;
  const out: number[] = [];
  ids.forEach((id, i) => {
    const s = stored?.[id];
    const spread = starts.length ? starts[Math.min(starts.length - 1, Math.floor((i * starts.length) / ids.length))] : 0;
    const pos = Math.max(min, Math.min(s ?? spread, text.length));
    out.push(Math.max(pos, out[i - 1] ?? min));
  });
  return out;
}

/** Keeps chords on the same words when text before them is edited, and end-of-line chords at the end. */
export function shiftTextPositions(
  stored: Record<string, number> | undefined,
  ids: string[],
  oldText: string,
  newText: string,
): Record<string, number> | undefined {
  if (!stored) return stored;
  let prefix = 0;
  while (prefix < oldText.length && prefix < newText.length && oldText[prefix] === newText[prefix]) prefix++;
  const delta = newText.length - oldText.length;
  let next: Record<string, number> | undefined;
  for (const id of ids) {
    const pos = stored[id];
    if (pos == null) continue;
    if (pos === oldText.length && pos > 0 && oldText.trim()) {
      next ??= { ...stored };
      next[id] = newText.length;
      continue;
    }
    if (pos <= prefix) continue;
    next ??= { ...stored };
    next[id] = Math.max(prefix, Math.min(newText.length, pos + delta));
  }
  return next ?? stored;
}
