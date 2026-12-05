import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getReelAudioAssets } from '../reel/audioAssets.js';
import { REEL_FPS } from '../reel/remotion/types.js';
import { computeReelDurationInFrames, renderReelVideo } from '../reel/renderer.js';
import { synthesizeSpeechWithTimings } from '../reel/tts.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUTPUT_DIR = path.resolve(__dirname, '../../preview-output');
const OUTPUT_FILE = path.join(OUTPUT_DIR, 'demo_reel.mp4');

async function main(): Promise<void> {
  const startedAt = Date.now();
  const narration =
    '¿Todavía respondes precios a mano a las once de la noche? Qué dolor. Mientras duermes, SpartanBot atiende WhatsApp en menos de un segundo, agenda citas en tu calendario y te avisa cuando la venta está lista. Tu equipo solo entra a cerrar.';

  console.log('[preview:reel] 1/3 Synthesizing speech (ElevenLabs -> Edge TTS fallback)…');
  const [speech, audioAssets] = await Promise.all([
    synthesizeSpeechWithTimings(narration),
    getReelAudioAssets(),
  ]);

  const durationInFrames = computeReelDurationInFrames(speech.durationMs, REEL_FPS);
  const totalSeconds = (durationInFrames / REEL_FPS).toFixed(2);

  console.log(
    `[preview:reel] TTS ready: provider=${speech.provider}, voice=${speech.voice}, audioMs=${speech.durationMs}ms, words=${speech.wordTimings.length}, frames=${durationInFrames} (${totalSeconds}s)`
  );

  console.log('[preview:reel] 2/3 Rendering 1080x1920 H.264 OpenMotion Reel via Remotion…');
  const mp4Buffer = await renderReelVideo({
    theme: 'reel_dark_pipeline',
    topTitle: 'Tu WhatsApp vendiendo 24/7 con IA',
    highlightWord: 'IA',
    scenes: [
      {
        step: '01',
        badge: 'WHATSAPP EN VIVO',
        title: 'SpartanBot responde al instante',
        subtitle: 'Consulta tu catálogo real y cotiza sin sonar robótico.',
        metric: '0.4s',
        visualType: 'chat_mockup',
        chatMessage: 'Hola! Tienen cupo para hoy a las 6pm? Cuánto cuesta?',
      },
      {
        step: '02',
        badge: 'DATO REAL',
        title: 'Atención sin pausas ni turnos',
        subtitle: 'Cero leads fríos a medianoche, respuestas en tiempo real.',
        metric: '24/7',
        visualType: 'big_metric',
      },
      {
        step: '03',
        badge: 'ALERTA EN VIVO',
        title: 'Cita confirmada en automático',
        subtitle: 'Calendario sincronizado y recordatorio enviado al cliente.',
        metric: '+300%',
        visualType: 'alert_popup',
        chatMessage: 'Nueva reserva confirmada · Cliente agendado hoy 6:00 PM',
      },
      {
        step: '04',
        badge: 'RESULTADO',
        title: 'Tu equipo solo entra a cerrar',
        subtitle: 'Todo ordenado en tu panel con historial completo.',
        metric: '100%',
        visualType: 'flow_zoom',
      },
    ],
    ctaText: 'Comenta FLUJO y te mostramos la arquitectura',
    wordTimings: speech.wordTimings,
    audioDataUri: speech.audioDataUri,
    bgAudioDataUri: audioAssets.bgMusicDataUri,
    whooshDataUri: audioAssets.whooshDataUri,
    popDataUri: audioAssets.popDataUri,
    durationInFrames,
    fps: REEL_FPS,
  });

  await mkdir(OUTPUT_DIR, { recursive: true });
  await writeFile(OUTPUT_FILE, mp4Buffer);

  const elapsedSec = ((Date.now() - startedAt) / 1000).toFixed(1);
  const sizeKb = (mp4Buffer.length / 1024).toFixed(1);
  console.log(
    `[preview:reel] 3/3 Done in ${elapsedSec}s -> ${OUTPUT_FILE} (${sizeKb} KB, ${totalSeconds}s @ ${REEL_FPS}fps)`
  );
}

main().catch((err) => {
  console.error('[preview:reel] Failed:', err);
  process.exit(1);
});
