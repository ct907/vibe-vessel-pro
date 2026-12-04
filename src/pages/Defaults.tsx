import { getAudioContext } from "@/lib/audio/context";
import { outputLatencySec } from "@/lib/audio/latency";
import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useDefaultsStore, DEFAULTS_FALLBACK } from "@/store/defaults";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ArrowLeft, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { listPreV4Backups, type PreV4Backup } from "@/lib/song-backup";
import { commitCurrentSongToRecents } from "@/lib/recent-projects";
import { useSongStore } from "@/store/song";
import { useTakesStore } from "@/store/takes";
import { useRecordingsStore } from "@/store/recordings";

function DefaultNumberInput({
  value, min, max, step, onCommit,
}: { value: number; min: number; max: number; step?: number; onCommit: (n: number) => void }) {
  const [draft, setDraft] = useState(String(value));
  useEffect(() => setDraft(String(value)), [value]);

  const commit = () => {
    const n = Number(draft);
    if (draft.trim() !== "" && Number.isFinite(n)) onCommit(n);
    else setDraft(String(value));
  };

  return (
    <Input
      type="number"
      min={min}
      max={max}
      step={step}
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }}
      className="w-28 font-mono-chord"
    />
  );
}

const Defaults = () => {
  const {
    defaultChordLengthBeats,
    defaultPatternBars,
    defaultOctave,
    setDefaultChordLength,
    setDefaultPatternBars,
    setDefaultOctave,
    recordLatencyMs,
    setRecordLatencyMs,
    reset,
  } = useDefaultsStore();

  const measuredMs = Math.round(outputLatencySec(getAudioContext()) * 1000);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b border-border bg-paper/85">
        <div className="mx-auto max-w-3xl px-4 py-4 flex items-center gap-3">
          <Button asChild variant="outline" size="sm">
            <Link to="/" aria-label="Back">
              <ArrowLeft className="h-4 w-4" /> Back
            </Link>
          </Button>
          <h1 className="font-display text-xl flex-1">Defaults</h1>
          <Button variant="ghost" size="sm" onClick={reset} title="Reset to factory defaults">
            <RotateCcw className="h-4 w-4" /> Reset
          </Button>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 py-6 space-y-6">
        <p className="text-sm text-muted-foreground">
          These defaults apply across all songs. They control how new chords and pattern blocks are created.
        </p>

        <Field
          label="Default chord length (beats)"
          help={`How long each new chord is when added to a pattern block. Default: ${DEFAULTS_FALLBACK.defaultChordLengthBeats}.`}
        >
          <DefaultNumberInput
            value={defaultChordLengthBeats}
            min={0.5}
            max={16}
            step={0.5}
            onCommit={setDefaultChordLength}
          />
        </Field>

        <Field
          label="Default pattern block length (bars)"
          help={`Number of bars in each new pattern block. Default: ${DEFAULTS_FALLBACK.defaultPatternBars}.`}
        >
          <DefaultNumberInput
            value={defaultPatternBars}
            min={1}
            max={32}
            onCommit={setDefaultPatternBars}
          />
        </Field>

        <Field
          label="Default octave"
          help={`Octave used when adding chords and auditioning them. Range 2–6. Default: ${DEFAULTS_FALLBACK.defaultOctave}.`}
        >
          <DefaultNumberInput
            value={defaultOctave}
            min={2}
            max={6}
            onCommit={setDefaultOctave}
          />
        </Field>

        <Field
          label="Recording delay adjustment (ms)"
          help={`Takes recorded over the backing are moved earlier by the delay this device reports (about ${measuredMs} ms here, plus the mic's own delay when the browser reports it). If takes still land late, add more; if early, go negative. Range −200 to 500.`}
        >
          <DefaultNumberInput
            value={recordLatencyMs}
            min={-200}
            max={500}
            onCommit={setRecordLatencyMs}
          />
        </Field>

        <PreV4Backups />
      </main>
    </div>
  );
};

/** Songs as they were saved before the file format update, so a writer can go back. */
function PreV4Backups() {
  const [backups, setBackups] = useState<PreV4Backup[]>([]);
  const navigate = useNavigate();
  useEffect(() => { void listPreV4Backups().then(setBackups); }, []);
  if (!backups.length) return null;

  const open = async (b: PreV4Backup) => {
    await commitCurrentSongToRecents();
    useSongStore.getState().loadFromJSON(b.song);
    if (b.takes) useTakesStore.getState().hydrate(b.takes);
    if (b.tracks) {
      useRecordingsStore.getState().clear();
      useRecordingsStore.getState().hydrate(b.tracks);
    }
    toast.success(`Opened the earlier copy of “${b.name}”`);
    navigate("/app");
  };
  const download = (b: PreV4Backup) => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(b.song, null, 2)], { type: "application/json" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `${b.name.replace(/[^\w\- ]+/g, "").trim() || "song"} (before update).json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="rounded-xl border border-border bg-card p-4 flex flex-col gap-2">
      <span className="text-sm font-medium">Copies from before the file update</span>
      <p className="text-xs text-muted-foreground">
        Songs are now saved in a new format. This is each song as it was before. If something looks wrong in a song,
        open its copy here; it replaces the current version of that song.
      </p>
      <ul className="flex flex-col gap-1.5">
        {backups.map((b) => (
          <li key={b.key} className="flex items-center gap-2">
            <span className="flex-1 truncate text-sm">{b.name}</span>
            <Button size="sm" variant="outline" onClick={() => download(b)}>Download</Button>
            <Button size="sm" variant="outline" onClick={() => void open(b)}>Open</Button>
          </li>
        ))}
      </ul>
    </div>
  );
}

interface FieldProps {
  label: string;
  help: string;
  children: React.ReactNode;
}

function Field({ label, help, children }: FieldProps) {
  return (
    <div className="rounded-xl border border-border bg-card p-4 flex flex-col gap-2">
      <div className="flex items-center justify-between gap-3">
        <label className="text-sm font-medium">{label}</label>
        {children}
      </div>
      <p className="text-xs text-muted-foreground">{help}</p>
    </div>
  );
}

export default Defaults;
