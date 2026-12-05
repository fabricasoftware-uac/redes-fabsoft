import { MsEdgeTTS, OUTPUT_FORMAT } from 'msedge-tts';
import { getEnv } from '../config/env.js';

export interface WordTiming {
  word: string;
  startMs: number;
  endMs: number;
}

export interface SpeechSynthesisResult {
  audioBuffer: Buffer;
  audioDataUri: string;
  wordTimings: WordTiming[];
  durationMs: number;
  voice: string;
}

interface EdgeMetadataEvent {
  Type?: string;
  Data?: {
    Offset?: number;
    Duration?: number;
    text?: {
      Text?: string;
    };
  };
}

interface EdgeMetadataPacket {
  Metadata?: EdgeMetadataEvent[];
}

export function sanitizeXmlText(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
    .replace(/\s+/g, ' ')
    .trim();
}

export function buildProportionalWordTimings(
  text: string,
  durationMs: number
): WordTiming[] {
  const words = text
    .trim()
    .split(/\s+/)
    .filter((w) => w.length > 0);

  if (words.length === 0) return [];

  const safeDuration = Math.max(durationMs, words.length * 180);
  const weights = words.map((w) => Math.max(2, w.replace(/[^\p{L}\p{N}]/gu, '').length));
  const totalWeight = weights.reduce((acc, n) => acc + n, 0) || words.length;

  let cursor = 0;
  return words.map((word, idx) => {
    const share = ((weights[idx] ?? 2) / totalWeight) * safeDuration;
    const startMs = Math.round(cursor);
    cursor += share;
    const endMs = idx === words.length - 1 ? Math.round(safeDuration) : Math.max(startMs + 60, Math.round(cursor));
    return { word, startMs, endMs };
  });
}

function estimateMp3DurationMsAt96Kbps(byteLength: number): number {
  // 96 kbps = 12,000 bytes/second = 12 bytes/ms
  if (byteLength <= 0) return 0;
  return Math.round((byteLength / 12000) * 1000);
}

function parseMetadataChunks(chunks: Buffer[]): WordTiming[] {
  const timings: WordTiming[] = [];

  for (const chunk of chunks) {
    const raw = chunk.toString('utf8').trim();
    if (!raw) continue;

    // A chunk can occasionally contain multiple concatenated JSON objects or a single one
    const candidates = raw
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line.length > 0);

    for (const candidate of candidates) {
      try {
        const packet = JSON.parse(candidate) as EdgeMetadataPacket;
        const items = packet.Metadata ?? [];
        for (const item of items) {
          if (item.Type !== 'WordBoundary' || !item.Data) continue;
          const word = item.Data.text?.Text?.trim();
          const offsetHns = item.Data.Offset;
          const durationHns = item.Data.Duration;

          if (!word || typeof offsetHns !== 'number' || typeof durationHns !== 'number') {
            continue;
          }

          // Edge TTS offsets & durations are in 100-nanosecond units (HNS): divide by 10,000 -> ms
          const startMs = Math.max(0, Math.round(offsetHns / 10_000));
          const durMs = Math.max(40, Math.round(durationHns / 10_000));
          timings.push({
            word,
            startMs,
            endMs: startMs + durMs,
          });
        }
      } catch {
        // Ignore non-JSON or partial diagnostic fragments
      }
    }
  }

  return timings.sort((a, b) => a.startMs - b.startMs);
}

export async function synthesizeSpeechWithTimings(
  narration: string,
  options?: { voice?: string; rate?: string }
): Promise<SpeechSynthesisResult> {
  const voice = options?.voice ?? getEnv().REEL_TTS_VOICE;
  const sanitized = sanitizeXmlText(narration);
  if (!sanitized) {
    throw new Error('Cannot synthesize empty narration text');
  }

  const tts = new MsEdgeTTS({
    connectionTimeoutMs: 15_000,
    synthesisTimeoutMs: 45_000,
  });

  try {
    await tts.setMetadata(
      voice,
      OUTPUT_FORMAT.AUDIO_24KHZ_96KBITRATE_MONO_MP3,
      { wordBoundaryEnabled: true }
    );

    const { audioStream, metadataStream } = tts.toStream(
      sanitized,
      options?.rate ? { rate: options.rate } : undefined
    );

    const audioChunks: Buffer[] = [];
    const metadataChunks: Buffer[] = [];

    if (metadataStream) {
      metadataStream.on('data', (chunk: Buffer | Uint8Array) => {
        metadataChunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      });
      metadataStream.on('error', () => {
        // Non-fatal: proportional fallback timings will be used if metadata fails
      });
    }

    await new Promise<void>((resolve, reject) => {
      audioStream.on('data', (chunk: Buffer | Uint8Array) => {
        audioChunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      });
      audioStream.on('end', resolve);
      audioStream.on('error', reject);
    });

    const audioBuffer = Buffer.concat(audioChunks);
    if (audioBuffer.length === 0) {
      throw new Error('Edge TTS returned empty audio stream');
    }

    const parsedTimings = parseMetadataChunks(metadataChunks);
    const estimatedMp3Ms = estimateMp3DurationMsAt96Kbps(audioBuffer.length);
    const lastTimingEndMs =
      parsedTimings.length > 0
        ? (parsedTimings[parsedTimings.length - 1]?.endMs ?? 0)
        : 0;

    const durationMs = Math.max(lastTimingEndMs, estimatedMp3Ms, 1500);

    const wordTimings =
      parsedTimings.length > 0
        ? parsedTimings
        : buildProportionalWordTimings(narration, durationMs);

    const audioDataUri = `data:audio/mpeg;base64,${audioBuffer.toString('base64')}`;

    return {
      audioBuffer,
      audioDataUri,
      wordTimings,
      durationMs,
      voice,
    };
  } finally {
    try {
      tts.close();
    } catch {
      // Ignore cleanup errors
    }
  }
}
