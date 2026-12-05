import { Readable } from 'node:stream';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  generateAmbientTechLoopWavBuffer,
  generatePopWavBuffer,
  generateWhooshWavBuffer,
} from '../src/reel/audioAssets.js';

const edgeToStreamMock = vi.fn();
const edgeSetMetadataMock = vi.fn();
const edgeCloseMock = vi.fn();

vi.mock('msedge-tts', () => {
  return {
    OUTPUT_FORMAT: {
      AUDIO_24KHZ_96KBITRATE_MONO_MP3: 'audio-24khz-96kbitrate-mono-mp3',
    },
    MsEdgeTTS: vi.fn().mockImplementation(() => ({
      setMetadata: edgeSetMetadataMock,
      toStream: edgeToStreamMock,
      close: edgeCloseMock,
    })),
  };
});

import {
  convertElevenLabsAlignmentToWordTimings,
  DEFAULT_EDGE_TTS_PITCH,
  DEFAULT_EDGE_TTS_RATE,
  synthesizeSpeechWithTimings,
} from '../src/reel/tts.js';

function createMockEdgeStreams() {
  const fakeMp3 = Buffer.alloc(12000, 0xaa); // ~1s at 96kbps
  const audioStream = Readable.from([fakeMp3]);
  const metadataJson = JSON.stringify({
    Metadata: [
      {
        Type: 'WordBoundary',
        Data: { Offset: 0, Duration: 3_500_000, text: { Text: 'Hola' } },
      },
      {
        Type: 'WordBoundary',
        Data: { Offset: 4_000_000, Duration: 4_500_000, text: { Text: 'mundo' } },
      },
    ],
  });
  const metadataStream = Readable.from([Buffer.from(metadataJson, 'utf8')]);
  return { audioStream, metadataStream };
}

describe('convertElevenLabsAlignmentToWordTimings', () => {
  it('groups character-level alignment arrays into exact WordTiming entries', () => {
    const text = 'Hola mundo IA!';
    const characters = [...text];
    const starts = characters.map((_, i) => i * 0.08);
    const ends = characters.map((_, i) => (i + 1) * 0.08);

    const timings = convertElevenLabsAlignmentToWordTimings({
      characters,
      character_start_times_seconds: starts,
      character_end_times_seconds: ends,
    });

    expect(timings).toEqual([
      { word: 'Hola', startMs: 0, endMs: 320 },
      { word: 'mundo', startMs: 400, endMs: 800 },
      { word: 'IA!', startMs: 880, endMs: 1120 },
    ]);
  });

  it('handles empty, null, and multiple consecutive spaces safely', () => {
    expect(convertElevenLabsAlignmentToWordTimings(null)).toEqual([]);
    expect(
      convertElevenLabsAlignmentToWordTimings({
        characters: [' ', ' ', 'O', 'K', ' '],
        character_start_times_seconds: [0, 0.05, 0.1, 0.2, 0.3],
        character_end_times_seconds: [0.05, 0.1, 0.2, 0.32, 0.4],
      })
    ).toEqual([{ word: 'OK', startMs: 100, endMs: 320 }]);
  });
});

describe('synthesizeSpeechWithTimings (ElevenLabs + Edge TTS fallback)', () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  it('uses ElevenLabs with-timestamps endpoint and decodes audio + wordTimings when API key is provided', async () => {
    const rawAudio = Buffer.from('fake-elevenlabs-mp3-payload');
    const alignmentChars = [...'Hola FabSoft'];
    const mockFetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          audio_base64: rawAudio.toString('base64'),
          alignment: {
            characters: alignmentChars,
            character_start_times_seconds: alignmentChars.map((_, i) => i * 0.1),
            character_end_times_seconds: alignmentChars.map((_, i) => (i + 1) * 0.1),
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );

    const result = await synthesizeSpeechWithTimings('Hola FabSoft', {
      elevenLabsApiKey: 'test-el-key',
      elevenLabsVoiceId: 'voice123',
      elevenLabsModelId: 'eleven_multilingual_v2',
      fetchFn: mockFetch as unknown as typeof fetch,
    });

    expect(mockFetch).toHaveBeenCalledTimes(1);
    const [calledUrl, init] = mockFetch.mock.calls[0] as [string, RequestInit];
    expect(calledUrl).toBe(
      'https://api.elevenlabs.io/v1/text-to-speech/voice123/with-timestamps'
    );
    expect(init.method).toBe('POST');
    expect((init.headers as Record<string, string>)['xi-api-key']).toBe('test-el-key');

    const parsedBody = JSON.parse(String(init.body)) as {
      text: string;
      model_id: string;
      voice_settings: Record<string, unknown>;
    };
    expect(parsedBody.text).toBe('Hola FabSoft');
    expect(parsedBody.model_id).toBe('eleven_multilingual_v2');
    expect(parsedBody.voice_settings).toEqual({
      stability: 0.35,
      similarity_boost: 0.8,
      style: 0.55,
      speed: 1.18,
      use_speaker_boost: true,
    });

    expect(result.provider).toBe('elevenlabs');
    expect(result.voice).toBe('elevenlabs:voice123');
    expect(result.audioBuffer.equals(rawAudio)).toBe(true);
    expect(result.audioDataUri).toBe(
      `data:audio/mpeg;base64,${rawAudio.toString('base64')}`
    );
    expect(result.wordTimings).toEqual([
      { word: 'Hola', startMs: 0, endMs: 400 },
      { word: 'FabSoft', startMs: 500, endMs: 1200 },
    ]);
    expect(edgeToStreamMock).not.toHaveBeenCalled();
  });

  it('falls back to energetic Edge TTS (+14% rate, +2Hz pitch) with warning when ElevenLabs returns 429', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const mockFetch = vi
      .fn()
      .mockResolvedValue(new Response('Quota exceeded', { status: 429 }));

    edgeSetMetadataMock.mockResolvedValue(undefined);
    edgeToStreamMock.mockReturnValue(createMockEdgeStreams());

    const result = await synthesizeSpeechWithTimings('Hola mundo', {
      elevenLabsApiKey: 'test-el-key',
      fetchFn: mockFetch as unknown as typeof fetch,
    });

    expect(mockFetch).toHaveBeenCalledTimes(1);
    expect(warnSpy).toHaveBeenCalledTimes(1);
    expect(edgeToStreamMock).toHaveBeenCalledWith('Hola mundo', {
      rate: DEFAULT_EDGE_TTS_RATE,
      pitch: DEFAULT_EDGE_TTS_PITCH,
    });
    expect(result.provider).toBe('edge_tts');
    expect(result.wordTimings).toEqual([
      { word: 'Hola', startMs: 0, endMs: 350 },
      { word: 'mundo', startMs: 400, endMs: 850 },
    ]);

    warnSpy.mockRestore();
  });
});

describe('procedural audioAssets WAV generators', () => {
  it('generates valid RIFF/WAVE 16-bit mono 24kHz buffers for whoosh, pop and ambient loop', () => {
    const whoosh = generateWhooshWavBuffer();
    const pop = generatePopWavBuffer();
    const bgLoop = generateAmbientTechLoopWavBuffer();

    for (const buf of [whoosh, pop, bgLoop]) {
      expect(buf.toString('ascii', 0, 4)).toBe('RIFF');
      expect(buf.toString('ascii', 8, 12)).toBe('WAVE');
      expect(buf.readUInt16LE(22)).toBe(1); // mono
      expect(buf.readUInt32LE(24)).toBe(24_000); // 24kHz
      expect(buf.readUInt16LE(34)).toBe(16); // 16-bit PCM
    }

    // 8s * 24000 * 2 bytes + 44 header = 384,044 bytes
    expect(bgLoop.length).toBe(44 + 8 * 24_000 * 2);
  });
});
