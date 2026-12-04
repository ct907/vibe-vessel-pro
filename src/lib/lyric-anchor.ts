/** Where chords sit over a lyric line: a character offset into its text, snapped to word starts by default. */

export function wordStarts(text: string): number[] {
  return Array.from(text.matchAll(/\S+/g), (m) => m.index ?? 0);
}

export function nearestWordStart(text: string, idx: number): number {
  const starts = wordStarts(text);
  if (!starts.length) return 0;
  return starts.reduce((best, s) => (Math.abs(s - idx) < Math.abs(best - idx) ? s : best), starts[0]);
}

/** Next (dir 1) or previous (dir -1) word start after `pos`, or null at the ends. */
export function stepWordStart(text: string, pos: number, dir: -1 | 1): number | null {
  const starts = wordStarts(text);
  const next = dir === 1 ? starts.find((s) => s > pos) : [...starts].reverse().find((s) => s < pos);
  return next ?? null;
}

/**
 * Text position for each chord, in the order given (left to right on the line).
 * A chord with no stored position spreads over the words by rank. Order never goes backwards.
 */
export function resolveTextPositions(text: string, ids: string[], stored: Record<string, number> | undefined): number[] {
  const starts = wordStarts(text);
  const out: number[] = [];
  ids.forEach((id, i) => {
    const s = stored?.[id];
    const spread = starts.length ? starts[Math.min(starts.length - 1, Math.floor((i * starts.length) / ids.length))] : 0;
    const pos = Math.min(s ?? spread, text.length);
    out.push(Math.max(pos, out[i - 1] ?? 0));
  });
  return out;
}

/** Keeps chords on the same words when text before them is edited. */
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
    if (pos == null || pos <= prefix) continue;
    next ??= { ...stored };
    next[id] = Math.max(prefix, Math.min(newText.length, pos + delta));
  }
  return next ?? stored;
}
