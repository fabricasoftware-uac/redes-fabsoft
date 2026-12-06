import { access, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, '../..');
const CUSTOM_BG_MP3_PATH = path.join(PROJECT_ROOT, 'assets', 'audio', 'bg.mp3');

export const AUDIO_SAMPLE_RATE = 24_000;

export interface ReelAudioAssets {
  whooshDataUri: string;
  popDataUri: string;
  bgMusicDataUri: string;
}

let cachedAssets: ReelAudioAssets | null = null;

/**
 * Encodes normalized mono floating-point PCM samples [-1, 1] into a 16-bit WAV Buffer.
 */
export function encodePcm16MonoWav(
  samples: Float32Array,
  sampleRate: number = AUDIO_SAMPLE_RATE
): Buffer {
  const numChannels = 1;
  const bitsPerSample = 16;
  const blockAlign = (numChannels * bitsPerSample) / 8;
  const byteRate = sampleRate * blockAlign;
  const dataSize = samples.length * blockAlign;
  const buffer = Buffer.alloc(44 + dataSize);

  // RIFF header
  buffer.write('RIFF', 0, 'ascii');
  buffer.writeUInt32LE(36 + dataSize, 4);
  buffer.write('WAVE', 8, 'ascii');

  // fmt chunk
  buffer.write('fmt ', 12, 'ascii');
  buffer.writeUInt32LE(16, 16); // PCM chunk size
  buffer.writeUInt16LE(1, 20); // AudioFormat = 1 (PCM)
  buffer.writeUInt16LE(numChannels, 22);
  buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(byteRate, 28);
  buffer.writeUInt16LE(blockAlign, 32);
  buffer.writeUInt16LE(bitsPerSample, 34);

  // data chunk
  buffer.write('data', 36, 'ascii');
  buffer.writeUInt32LE(dataSize, 40);

  for (let i = 0; i < samples.length; i++) {
    const clamped = Math.max(-1, Math.min(1, samples[i] ?? 0));
    const int16 = clamped < 0 ? Math.round(clamped * 32768) : Math.round(clamped * 32767);
    buffer.writeInt16LE(int16, 44 + i * 2);
  }

  return buffer;
}

function createMulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Generates a smooth ~260ms band-pass filtered noise sweep ("whoosh") for scene transitions.
 */
export function generateWhooshWavBuffer(
  sampleRate: number = AUDIO_SAMPLE_RATE
): Buffer {
  const durationSec = 0.26;
  const totalSamples = Math.round(durationSec * sampleRate);
  const samples = new Float32Array(totalSamples);
  const rand = createMulberry32(0xfa850f71);

  // Time-varying biquad bandpass filter state
  let x1 = 0;
  let x2 = 0;
  let y1 = 0;
  let y2 = 0;

  let peak = 0;

  for (let i = 0; i < totalSamples; i++) {
    const t = i / (totalSamples - 1);
    const white = rand() * 2 - 1;

    // Smooth arch center frequency sweep: 280Hz -> 1650Hz -> 360Hz
    const sweepShape = Math.sin(Math.PI * t);
    const centerHz = 280 + 1370 * sweepShape * sweepShape;
    const q = 1.65;

    const omega = (2 * Math.PI * centerHz) / sampleRate;
    const alpha = Math.sin(omega) / (2 * q);
    const cosOmega = Math.cos(omega);

    const b0 = alpha;
    const b1 = 0;
    const b2 = -alpha;
    const a0 = 1 + alpha;
    const a1 = -2 * cosOmega;
    const a2 = 1 - alpha;

    const filtered =
      (b0 * white + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0;

    x2 = x1;
    x1 = white;
    y2 = y1;
    y1 = filtered;

    // Smooth Hann-like fade-in/out envelope
    const env = Math.pow(Math.sin(Math.PI * t), 1.4);
    const out = filtered * env;
    samples[i] = out;
    const abs = Math.abs(out);
    if (abs > peak) peak = abs;
  }

  // Normalize to clean target peak (0.68) with zero clipping
  if (peak > 1e-6) {
    const gain = 0.68 / peak;
    for (let i = 0; i < totalSamples; i++) {
      samples[i] = (samples[i] ?? 0) * gain;
    }
  }

  return encodePcm16MonoWav(samples, sampleRate);
}

/**
 * Generates a crisp ~110ms UI bubble pop (smooth pitch sweep 320Hz -> 680Hz).
 */
export function generatePopWavBuffer(
  sampleRate: number = AUDIO_SAMPLE_RATE
): Buffer {
  const durationSec = 0.11;
  const totalSamples = Math.round(durationSec * sampleRate);
  const samples = new Float32Array(totalSamples);

  let phase = 0;
  let phase2 = 0;

  for (let i = 0; i < totalSamples; i++) {
    const t = i / (totalSamples - 1);
    // Smooth ease-out pitch sweep 320Hz -> 680Hz
    const eased = 1 - Math.pow(1 - t, 2.2);
    const freq = 320 + (680 - 320) * eased;

    phase += (2 * Math.PI * freq) / sampleRate;
    phase2 += (2 * Math.PI * freq * 2) / sampleRate;

    // Fast 6ms attack, smooth exponential decay, zero-click tail fade
    const attack = Math.min(1, i / (0.006 * sampleRate));
    const decay = Math.exp(-t * 5.2);
    const tailFade = t > 0.85 ? (1 - t) / 0.15 : 1;
    const env = attack * decay * tailFade;

    const tone = Math.sin(phase) * 0.86 + Math.sin(phase2) * 0.14;
    samples[i] = tone * env * 0.72;
  }

  return encodePcm16MonoWav(samples, sampleRate);
}

/**
 * Generates a seamlessly loopable 8-second warm ambient tech loop (chords + soft rhythmic pulse).
 * Frequencies are snapped to integer cycles over 8s to guarantee zero clicks at the loop seam.
 */
export function generateAmbientTechLoopWavBuffer(
  sampleRate: number = AUDIO_SAMPLE_RATE
): Buffer {
  const durationSec = 8.0;
  const totalSamples = Math.round(durationSec * sampleRate);
  const samples = new Float32Array(totalSamples);

  // Snap frequency to integer cycles over 8 seconds for click-free seamless looping
  const snap = (hz: number): number => Math.round(hz * durationSec) / durationSec;

  // 4 upbeat, bright major-key chords (2 seconds each): Cadd9 -> G6 -> Fmaj9 -> Gadd9
  const chords: number[][] = [
    [snap(130.81), snap(261.63), snap(329.63), snap(392.0), snap(587.33)], // Cadd9
    [snap(98.0), snap(246.94), snap(293.66), snap(392.0), snap(493.88)],   // G6
    [snap(174.61), snap(261.63), snap(329.63), snap(440.0), snap(523.25)], // Fmaj7
    [snap(196.0), snap(246.94), snap(293.66), snap(392.0), snap(587.33)],  // G
  ];

  // Cheerful, bouncy upbeat marimba/pluck melody (32 sixteenth/eighth-note steps over 8s at 120 BPM)
  const arpNotes = [
    snap(523.25), snap(659.25), snap(783.99), snap(1046.5), snap(783.99), snap(659.25), snap(587.33), snap(659.25),
    snap(493.88), snap(587.33), snap(783.99), snap(987.77), snap(783.99), snap(587.33), snap(659.25), snap(783.99),
    snap(523.25), snap(659.25), snap(880.0), snap(1046.5), snap(880.0), snap(659.25), snap(523.25), snap(659.25),
    snap(587.33), snap(783.99), snap(987.77), snap(1174.66), snap(987.77), snap(783.99), snap(659.25), snap(587.33),
  ];

  let peak = 0;
  let noiseSeed = 0x98765432;

  for (let i = 0; i < totalSamples; i++) {
    const tSec = i / sampleRate;

    // Chord index (2.0s per chord) with smooth 200ms crossfade
    const chordPos = tSec / 2.0;
    const chordIdx = Math.floor(chordPos) % chords.length;
    const nextChordIdx = (chordIdx + 1) % chords.length;
    const chordFrac = chordPos - Math.floor(chordPos);

    const fadeWindow = 0.1;
    const crossfade =
      chordFrac > 1 - fadeWindow
        ? (chordFrac - (1 - fadeWindow)) / fadeWindow
        : 0;
    const blendNext = 0.5 - 0.5 * Math.cos(Math.PI * crossfade);
    const blendCurr = 1 - blendNext;

    const currChord = chords[chordIdx] ?? chords[0]!;
    const nextChord = chords[nextChordIdx] ?? chords[0]!;

    let pad = 0;
    for (let n = 0; n < currChord.length; n++) {
      const f = currChord[n]!;
      const weight = n === 0 ? 0.28 : 0.16;
      pad +=
        blendCurr *
        weight *
        (Math.sin(2 * Math.PI * f * tSec) * 0.8 +
          Math.sin(2 * Math.PI * f * 2 * tSec) * 0.2);
    }
    for (let n = 0; n < nextChord.length; n++) {
      const f = nextChord[n]!;
      const weight = n === 0 ? 0.28 : 0.16;
      pad +=
        blendNext *
        weight *
        (Math.sin(2 * Math.PI * f * tSec) * 0.8 +
          Math.sin(2 * Math.PI * f * 2 * tSec) * 0.2);
    }

    // Upbeat 120 BPM bounce (2 beats/sec = 16 beats in 8s)
    const beatFrac = (tSec * 2.0) % 1;
    const sidechain = 0.76 + 0.24 * Math.sin(Math.PI * Math.min(1, beatFrac * 1.5));

    // Punchy warm upbeat kick on every beat
    const kickEnv = Math.exp(-beatFrac * 11.5);
    const kickFreq = snap(68) + 52 * Math.exp(-beatFrac * 28);
    const kick = Math.sin(2 * Math.PI * kickFreq * beatFrac * 0.5) * kickEnv * 0.26;

    // Bright off-beat soft hi-hat shimmer (adds cheerful groove)
    const offBeatFrac = (tSec * 2.0 + 0.5) % 1;
    noiseSeed = (noiseSeed * 1664525 + 1013904223) >>> 0;
    const white = (noiseSeed / 0xffffffff) * 2 - 1;
    const hihatEnv = Math.exp(-offBeatFrac * 38);
    const hihat = white * hihatEnv * 0.06;

    // Cheerful bouncy marimba/pluck melody every 0.25s (eighth-notes at 120 BPM)
    const eighthPos = tSec * 4.0;
    const arpIdx = Math.floor(eighthPos) % arpNotes.length;
    const eighthFrac = eighthPos - Math.floor(eighthPos);
    const arpFreq = arpNotes[arpIdx] ?? snap(523.25);
    const arpAttack = Math.min(1, eighthFrac / 0.03);
    const arpDecay = Math.exp(-eighthFrac * 6.5);
    const arpTone =
      (Math.sin(2 * Math.PI * arpFreq * tSec) * 0.75 +
        Math.sin(2 * Math.PI * arpFreq * 2 * tSec) * 0.25) *
      arpAttack *
      arpDecay *
      0.16;

    const mixed = pad * sidechain + kick + hihat + arpTone;
    samples[i] = mixed;
    const abs = Math.abs(mixed);
    if (abs > peak) peak = abs;
  }

  // Normalize to clean ceiling (0.58) so there is zero clipping or distortion
  if (peak > 1e-6) {
    const gain = 0.58 / peak;
    for (let i = 0; i < totalSamples; i++) {
      samples[i] = (samples[i] ?? 0) * gain;
    }
  }

  return encodePcm16MonoWav(samples, sampleRate);
}

async function fileExists(targetPath: string): Promise<boolean> {
  try {
    await access(targetPath);
    return true;
  } catch {
    return false;
  }
}

export async function getReelAudioAssets(): Promise<ReelAudioAssets> {
  if (cachedAssets) {
    return cachedAssets;
  }

  const whooshBuffer = generateWhooshWavBuffer();
  const popBuffer = generatePopWavBuffer();

  let bgMusicDataUri: string;
  if (await fileExists(CUSTOM_BG_MP3_PATH)) {
    const mp3Buffer = await readFile(CUSTOM_BG_MP3_PATH);
    bgMusicDataUri = `data:audio/mpeg;base64,${mp3Buffer.toString('base64')}`;
  } else {
    const bgWavBuffer = generateAmbientTechLoopWavBuffer();
    bgMusicDataUri = `data:audio/wav;base64,${bgWavBuffer.toString('base64')}`;
  }

  cachedAssets = {
    whooshDataUri: `data:audio/wav;base64,${whooshBuffer.toString('base64')}`,
    popDataUri: `data:audio/wav;base64,${popBuffer.toString('base64')}`,
    bgMusicDataUri,
  };

  return cachedAssets;
}
