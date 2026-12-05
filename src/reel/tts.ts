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
  provider: 'elevenlabs' | 'edge_tts';
}

export interface ElevenLabsAlignment {
  characters: string[];
  character_start_times_seconds: number[];
  character_end_times_seconds: number[];
}

interface ElevenLabsWithTimestampsResponse {
  audio_base64?: string;
  alignment?: ElevenLabsAlignment | null;
  normalized_alignment?: ElevenLabsAlignment | null;
}

export interface SynthesizeSpeechOptions {
  voice?: string;
  rate?: string;
  pitch?: string;
  elevenLabsApiKey?: string;
  elevenLabsVoiceId?: string;
  elevenLabsModelId?: string;
  fetchFn?: typeof fetch;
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

export const DEFAULT_EDGE_TTS_RATE = '+18%';
export const DEFAULT_EDGE_TTS_PITCH = '+2Hz';
export const DEFAULT_ELEVENLABS_SPEED = 1.18;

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
  const weights = words.map((w) =>
    Math.max(2, w.replace(/[^\p{L}\p{N}]/gu, '').length)
  );
  const totalWeight = weights.reduce((acc, n) => acc + n, 0) || words.length;

  let cursor = 0;
  return words.map((word, idx) => {
    const share = ((weights[idx] ?? 2) / totalWeight) * safeDuration;
    const startMs = Math.round(cursor);
    cursor += share;
    const endMs =
      idx === words.length - 1
        ? Math.round(safeDuration)
        : Math.max(startMs + 60, Math.round(cursor));
    return { word, startMs, endMs };
  });
}

export function convertElevenLabsAlignmentToWordTimings(
  alignment: ElevenLabsAlignment | null | undefined
): WordTiming[] {
  if (!alignment) return [];

  const {
    characters,
    character_start_times_seconds: starts,
    character_end_times_seconds: ends,
  } = alignment;

  if (
    !Array.isArray(characters) ||
    !Array.isArray(starts) ||
    !Array.isArray(ends) ||
    characters.length === 0
  ) {
    return [];
  }

  const len = Math.min(characters.length, starts.length, ends.length);
  const timings: WordTiming[] = [];

  let currentWord = '';
  let wordStartSec: number | null = null;
  let wordEndSec: number | null = null;

  const flushWord = (): void => {
    const trimmed = currentWord.trim();
    if (trimmed.length > 0 && wordStartSec !== null && wordEndSec !== null) {
      const startMs = Math.max(0, Math.round(wordStartSec * 1000));
      const endMs = Math.max(startMs + 40, Math.round(wordEndSec * 1000));
      timings.push({ word: trimmed, startMs, endMs });
    }
    currentWord = '';
    wordStartSec = null;
    wordEndSec = null;
  };

  for (let i = 0; i < len; i++) {
    const ch = characters[i] ?? '';
    const startSec = starts[i];
    const endSec = ends[i];

    if (/\s/.test(ch)) {
      flushWord();
      continue;
    }

    if (wordStartSec === null && typeof startSec === 'number' && Number.isFinite(startSec)) {
      wordStartSec = startSec;
    }
    if (typeof endSec === 'number' && Number.isFinite(endSec)) {
      wordEndSec = endSec;
    }
    currentWord += ch;
  }

  flushWord();

  return timings.sort((a, b) => a.startMs - b.startMs);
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

          if (
            !word ||
            typeof offsetHns !== 'number' ||
            typeof durationHns !== 'number'
          ) {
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

async function synthesizeWithElevenLabs(
  narration: string,
  config: {
    apiKey: string;
    voiceId: string;
    modelId: string;
    fetchFn: typeof fetch;
  }
): Promise<SpeechSynthesisResult> {
  const url = `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(config.voiceId)}/with-timestamps`;

  const response = await config.fetchFn(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'xi-api-key': config.apiKey,
    },
    body: JSON.stringify({
      text: narration.trim(),
      model_id: config.modelId,
      voice_settings: {
        stability: 0.35,
        similarity_boost: 0.8,
        style: 0.55,
        speed: DEFAULT_ELEVENLABS_SPEED,
        use_speaker_boost: true,
      },
    }),
    signal: AbortSignal.timeout(45_000),
  });

  if (!response.ok) {
    const errorText = await response.text().catch(() => '');
    throw new Error(
      `ElevenLabs API HTTP ${response.status}: ${errorText.slice(0, 240)}`
    );
  }

  const payload = (await response.json()) as ElevenLabsWithTimestampsResponse;
  if (!payload.audio_base64 || typeof payload.audio_base64 !== 'string') {
    throw new Error('ElevenLabs API response missing audio_base64');
  }

  const audioBuffer = Buffer.from(payload.audio_base64, 'base64');
  if (audioBuffer.length === 0) {
    throw new Error('ElevenLabs API returned empty audio buffer');
  }

  const parsedTimings = convertElevenLabsAlignmentToWordTimings(
    payload.alignment ?? payload.normalized_alignment
  );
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
    voice: `elevenlabs:${config.voiceId}`,
    provider: 'elevenlabs',
  };
}

async function synthesizeWithEdgeTts(
  narration: string,
  options?: { voice?: string; rate?: string; pitch?: string }
): Promise<SpeechSynthesisResult> {
  const voice = options?.voice ?? getEnv().REEL_TTS_VOICE;
  const rate = options?.rate ?? DEFAULT_EDGE_TTS_RATE;
  const pitch = options?.pitch ?? DEFAULT_EDGE_TTS_PITCH;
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

    const { audioStream, metadataStream } = tts.toStream(sanitized, {
      rate,
      pitch,
    });

    const audioChunks: Buffer[] = [];
    const metadataChunks: Buffer[] = [];

    if (metadataStream) {
      metadataStream.on('data', (chunk: Buffer | Uint8Array) => {
        metadataChunks.push(
          Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
        );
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
      provider: 'edge_tts',
    };
  } finally {
    try {
      tts.close();
    } catch {
      // Ignore cleanup errors
    }
  }
}

export async function synthesizeSpeechWithTimings(
  narration: string,
  options?: SynthesizeSpeechOptions
): Promise<SpeechSynthesisResult> {
  const trimmed = narration.trim();
  if (!trimmed) {
    throw new Error('Cannot synthesize empty narration text');
  }

  const env = getEnv();
  const elevenLabsApiKey =
    options?.elevenLabsApiKey !== undefined
      ? options.elevenLabsApiKey
      : env.ELEVENLABS_API_KEY;

  if (elevenLabsApiKey && elevenLabsApiKey.trim().length > 0) {
    const voiceId = options?.elevenLabsVoiceId ?? env.ELEVENLABS_VOICE_ID;
    const modelId = options?.elevenLabsModelId ?? env.ELEVENLABS_MODEL_ID;
    const fetchFn = options?.fetchFn ?? globalThis.fetch;

    try {
      return await synthesizeWithElevenLabs(trimmed, {
        apiKey: elevenLabsApiKey.trim(),
        voiceId,
        modelId,
        fetchFn,
      });
    } catch (err) {
      const reason = err instanceof Error ? err.message : String(err);
      console.warn(
        `[tts] ElevenLabs synthesis failed (${reason}). Falling back to Edge TTS (rate=${options?.rate ?? DEFAULT_EDGE_TTS_RATE}, pitch=${options?.pitch ?? DEFAULT_EDGE_TTS_PITCH}).`
      );
    }
  }

  return synthesizeWithEdgeTts(trimmed, {
    voice: options?.voice,
    rate: options?.rate,
    pitch: options?.pitch,
  });
}
