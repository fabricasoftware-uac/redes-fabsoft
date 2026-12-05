import type { ReelScene, ReelTheme } from '../../ai/schemas.js';
import type { WordTiming } from '../tts.js';

export const REEL_COMPOSITION_ID = 'FabSoftReel';
export const REEL_WIDTH = 1080;
export const REEL_HEIGHT = 1920;
export const REEL_FPS = 30;
export const REEL_OUTRO_SECONDS = 2.5;

export type ReelCompositionProps = {
  theme: ReelTheme;
  topTitle: string;
  highlightWord: string | null;
  scenes: ReelScene[];
  ctaText: string;
  wordTimings: WordTiming[];
  audioDataUri: string | null;
  durationInFrames: number;
  fps: number;
};

export const DEFAULT_REEL_PROPS: ReelCompositionProps = {
  theme: 'reel_dark_pipeline',
  topTitle: 'Tu WhatsApp vendiendo 24/7 con IA',
  highlightWord: 'IA',
  scenes: [
    {
      step: '01',
      badge: 'TRIGGER',
      title: 'Cliente escribe a las 2 AM',
      subtitle: 'Pregunta por precios y disponibilidad desde Instagram.',
      metric: '< 1s',
    },
    {
      step: '02',
      badge: 'IA + MEMORIA',
      title: 'SpartanBot analiza contexto',
      subtitle: 'Consulta catálogo y agenda real sin respuestas robóticas.',
      metric: '24/7',
    },
    {
      step: '03',
      badge: 'ACCION',
      title: 'Reserva y pago automático',
      subtitle: 'Confirma cita en calendario y envía resumen al cliente.',
      metric: '+3x',
    },
    {
      step: '04',
      badge: 'RESULTADO',
      title: 'Equipo enfocado en cerrar',
      subtitle: 'Cero leads fríos al amanecer, todo en tu panel.',
      metric: '100%',
    },
  ],
  ctaText: 'Comenta FLUJO y te mostramos la arquitectura',
  wordTimings: [
    { word: 'Mientras', startMs: 0, endMs: 450 },
    { word: 'duermes,', startMs: 450, endMs: 900 },
    { word: 'tu', startMs: 900, endMs: 1150 },
    { word: 'negocio', startMs: 1150, endMs: 1650 },
    { word: 'puede', startMs: 1650, endMs: 2050 },
    { word: 'seguir', startMs: 2050, endMs: 2500 },
    { word: 'vendiendo.', startMs: 2500, endMs: 3100 },
  ],
  audioDataUri: null,
  durationInFrames: 180,
  fps: REEL_FPS,
};
