import { encodeWav } from "@/lib/export/wav-stems";

export const MAX_STRETCH = 0.25;

/** Playback rate for a clip that should become `targetSec` long. Above 1 is faster. */
export function stretchRate(currentSec: number, targetSec: number): number {
  return currentSec / targetSec;
}

export function withinStretchCap(rate: number): boolean {
  return Math.abs(rate - 1) <= MAX_STRETCH + 1e-9;
}

const CHUNK = 4096;

/**
 * Pitch-preserving time stretch of raw channels. The engine is imported here,
 * on first use, so it stays out of the main bundle until a clip is stretched.
 */
export async function stretchChannels(channels: Float32Array[], sampleRate: number, rate: number): Promise<Float32Array[]> {
  const { SoundTouch } = await import("@soundtouchjs/core");
  const st = new SoundTouch({ sampleRate });
  st.stretch.tempo = rate;
  const frames = channels[0].length;
  const left = channels[0];
  const right = channels[1] ?? channels[0];
  const outL: number[] = [];
  const outR: number[] = [];
  const pull = () => {
    const n = st.outputBuffer.frameCount;
    if (!n) return;
    const buf = new Float32Array(n * 2);
    st.outputBuffer.extract(buf, 0, n);
    st.outputBuffer.receive(n);
    for (let i = 0; i < n; i++) { outL.push(buf[2 * i]); outR.push(buf[2 * i + 1]); }
  };
  const tail = Math.ceil(sampleRate / 2);
  for (let pos = 0; pos < frames + tail; pos += CHUNK) {
    const n = Math.min(CHUNK, frames + tail - pos);
    const buf = new Float32Array(n * 2);
    for (let i = 0; i < n && pos + i < frames; i++) { buf[2 * i] = left[pos + i]; buf[2 * i + 1] = right[pos + i]; }
    st.inputBuffer.putSamples(buf, 0, n);
    st.process();
    pull();
  }
  const want = Math.round(frames / rate);
  const fit = (a: number[]) => Float32Array.from({ length: want }, (_, i) => a[i] ?? 0);
  return channels.length > 1 ? [fit(outL), fit(outR)] : [fit(outL)];
}

export async function bakeStretch(input: AudioBuffer, rate: number): Promise<Blob> {
  const channels = Array.from({ length: input.numberOfChannels }, (_, c) => input.getChannelData(c));
  const out = await stretchChannels(channels, input.sampleRate, rate);
  const buf = new AudioBuffer({ length: out[0].length, numberOfChannels: out.length, sampleRate: input.sampleRate });
  out.forEach((ch, c) => buf.copyToChannel(ch as Float32Array<ArrayBuffer>, c));
  return new Blob([encodeWav(buf)], { type: "audio/wav" });
}
