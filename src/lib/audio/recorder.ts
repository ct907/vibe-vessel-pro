import { inputLatencySec } from "@/lib/audio/latency";
import { getAudioContext } from "@/lib/audio/context";
import { normalizeRecording } from "@/lib/audio/normalize";

const MIME_PREFERENCES = [
  "audio/webm;codecs=opus",
  "audio/webm",
  "audio/ogg;codecs=opus",
  "audio/mp4;codecs=mp4a",
  "audio/mp4",
];

export function pickSupportedMime(): string {
  if (typeof MediaRecorder === "undefined") return "audio/webm";
  for (const m of MIME_PREFERENCES) {
    try {
      if (MediaRecorder.isTypeSupported(m)) return m;
    } catch {
      /* noop */
    }
  }
  return "audio/webm";
}

export interface RecorderHandle {
  stop: () => Promise<{ blob: Blob; durationSec: number; mime: string }>;
  cancel: () => void;
  mime: string;
  /** Mic delay reported by the browser for this take, in seconds. */
  inputLatencySec: number;
}

export async function startRecording(opts: {
  onLevel?: (level: number) => void;
  deviceId?: string | null;
}): Promise<RecorderHandle> {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: opts.deviceId ? { deviceId: { exact: opts.deviceId } } : true,
  });
  const mime = pickSupportedMime();

  // Record the mic stream itself. Recording an AudioContext destination instead
  // captured nothing whenever the context was suspended or interrupted (iOS does
  // this when the mic opens), leaving an empty 0:00 take. Peak normalization to
  // -2 dBFS happens after stop().
  const recorder = new MediaRecorder(stream, { mimeType: mime });
  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) chunks.push(e.data);
  };

  // Level monitor only — it's fine for the meter to stay still if the context isn't running.
  const ac = getAudioContext();
  const src = ac.createMediaStreamSource(stream);
  const analyser = ac.createAnalyser();
  analyser.fftSize = 1024;
  src.connect(analyser);
  const data = new Uint8Array(analyser.fftSize);
  let rafId = 0;
  const tick = () => {
    analyser.getByteTimeDomainData(data);
    let sumSq = 0;
    for (let i = 0; i < data.length; i++) {
      const v = (data[i] - 128) / 128;
      sumSq += v * v;
    }
    const rms = Math.sqrt(sumSq / data.length);
    opts.onLevel?.(Math.min(1, rms));
    rafId = requestAnimationFrame(tick);
  };
  rafId = requestAnimationFrame(tick);

  // No timeslice: one complete file at stop. Sliced recordings come out as
  // fragmented MP4 on Safari, which decodeAudioData can't read.
  recorder.start();
  const startedAt = performance.now();

  const stop = (): Promise<{ blob: Blob; durationSec: number; mime: string }> =>
    new Promise((resolve, reject) => {
      recorder.onstop = async () => {
        cancelAnimationFrame(rafId);
        try { src.disconnect(); } catch { /* noop */ }
        stream.getTracks().forEach((t) => t.stop());
        try {
          const raw = new Blob(chunks, { type: mime });
          if (raw.size === 0) throw new Error("No audio was captured");
          const normalized = await normalizeRecording(raw);
          resolve({
            blob: normalized.blob,
            // A file the browser can play but not decode still has a length.
            durationSec: normalized.durationSec || (performance.now() - startedAt) / 1000,
            mime: normalized.mime,
          });
        } catch (e) {
          reject(e);
        }
      };
      try {
        recorder.stop();
      } catch (e) {
        reject(e);
      }
    });

  const cancel = () => {
    cancelAnimationFrame(rafId);
    try { recorder.stop(); } catch { /* noop */ }
    try { src.disconnect(); } catch { /* noop */ }
    stream.getTracks().forEach((t) => t.stop());
  };

  return { stop, cancel, mime, inputLatencySec: inputLatencySec(stream) };
}
