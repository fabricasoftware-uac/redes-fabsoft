import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { REEL_FPS } from '../reel/remotion/types.js';
import { computeReelDurationInFrames, renderReelVideo } from '../reel/renderer.js';
import { synthesizeSpeechWithTimings } from '../reel/tts.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUTPUT_DIR = path.resolve(__dirname, '../../preview-output');
const OUTPUT_FILE = path.join(OUTPUT_DIR, 'demo_reel.mp4');

async function main(): Promise<void> {
  const startedAt = Date.now();
  const narration =
    'Tu negocio puede vender mientras duermes con inteligencia artificial conectada a WhatsApp.';

  console.log('[preview:reel] 1/3 Synthesizing speech with Edge TTS…');
  const speech = await synthesizeSpeechWithTimings(narration);
  const durationInFrames = computeReelDurationInFrames(speech.durationMs, REEL_FPS);
  const totalSeconds = (durationInFrames / REEL_FPS).toFixed(2);

  console.log(
    `[preview:reel] TTS ready: voice=${speech.voice}, audioMs=${speech.durationMs}ms, words=${speech.wordTimings.length}, frames=${durationInFrames} (${totalSeconds}s)`
  );

  console.log('[preview:reel] 2/3 Rendering 1080x1920 H.264 Reel via Remotion…');
  const mp4Buffer = await renderReelVideo({
    theme: 'reel_dark_pipeline',
    topTitle: 'Tu WhatsApp vendiendo 24/7 con IA',
    highlightWord: 'IA',
    scenes: [
      {
        step: '01',
        badge: 'TRIGGER',
        title: 'Mensaje a las 2 AM',
        subtitle: 'Un cliente escribe preguntando precios desde Instagram.',
        metric: '< 1s',
      },
      {
        step: '02',
        badge: 'IA + MEMORIA',
        title: 'SpartanBot responde',
        subtitle: 'Consulta tu catálogo real y resuelve dudas sin fricción.',
        metric: '24/7',
      },
      {
        step: '03',
        badge: 'AGENDA',
        title: 'Cita confirmada sola',
        subtitle: 'Reserva en calendario y envía recordatorio automático.',
        metric: '+3x',
      },
      {
        step: '04',
        badge: 'RESULTADO',
        title: 'Cero leads perdidos',
        subtitle: 'Tu equipo amanece con ventas listas para cerrar.',
        metric: '100%',
      },
    ],
    ctaText: 'Comenta FLUJO para ver la arquitectura',
    wordTimings: speech.wordTimings,
    audioDataUri: speech.audioDataUri,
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
