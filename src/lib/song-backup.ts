// Copies of songs as they were before the v4 file format, kept so a writer can go
// back if the conversion ever lost something. Each song is copied once: the first
// time its pre-v4 version is about to be overwritten.

import { createStore, entries, get, set } from "idb-keyval";
import type { RecentProject } from "@/lib/recent-projects";

const store = createStore("songwriters-notebook-backup", "pre-v4");

export interface PreV4Backup {
  /** "live" for the autosaved song, otherwise the library song's id. */
  key: string;
  name: string;
  savedAt: number;
  /** The song file as it was (v1–v3). */
  song: unknown;
  takes?: RecentProject["takes"];
  tracks?: RecentProject["tracks"];
}

export const isPreV4 = (song: unknown) => {
  const v = (song as { version?: unknown } | null)?.version;
  return typeof v === "number" && v < 4;
};

export async function backupPreV4(backup: PreV4Backup): Promise<void> {
  if (!isPreV4(backup.song)) return;
  try {
    if (await get(backup.key, store)) return;
    await set(backup.key, backup, store);
  } catch {
    /* storage full or unavailable: the original stays readable, only the copy is missing */
  }
}

export async function listPreV4Backups(): Promise<PreV4Backup[]> {
  try {
    return ((await entries(store)) as [string, PreV4Backup][]).map(([, b]) => b).sort((a, b) => b.savedAt - a.savedAt);
  } catch {
    return [];
  }
}
