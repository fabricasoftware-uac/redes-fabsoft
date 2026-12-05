import type { ReelScene, ReelTheme } from '../../ai/schemas.js';
import type { WordTiming } from '../tts.js';

export const REEL_COMPOSITION_ID = 'FabSoftReel';
export const REEL_WIDTH = 1080;
export const REEL_HEIGHT = 1920;
export const REEL_FPS = 30;
export const REEL_HOOK_SECONDS = 2.8;
export const REEL_OUTRO_SECONDS = 2.5;

export type ReelCompositionProps = {
  theme: ReelTheme;
  topTitle: string;
  highlightWord: string | null;
  scenes: ReelScene[];
  ctaText: string;
  wordTimings: WordTiming[];
  audioDataUri: string | null;
  bgAudioDataUri?: string | null;
  whooshDataUri?: string | null;
  popDataUri?: string | null;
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
      badge: 'WHATSAPP EN VIVO',
      title: 'SpartanBot responde al instante',
      subtitle: 'Cotiza y agenda automáticamente sin sonar robótico.',
      metric: '0.4s',
      visualType: 'chat_mockup',
      chatMessage: 'Hola! Tienen cupo para hoy a las 6pm? Cuánto cuesta?',
    },
    {
      step: '02',
      badge: 'IMPACTO REAL',
      title: 'Atención sin pausas ni turnos',
      subtitle: 'Responde a las 2 AM igual de bien que a las 10 AM.',
      metric: '24/7',
      visualType: 'big_metric',
    },
    {
      step: '03',
      badge: 'NOTIFICACIÓN',
      title: 'Cita agendada en automático',
      subtitle: 'Calendario sincronizado y recordatorio listo para el cliente.',
      metric: '+3x',
      visualType: 'alert_popup',
      chatMessage: 'Nueva reserva confirmada · Cliente agendado hoy 6:00 PM',
    },
    {
      step: '04',
      badge: 'RESULTADO',
      title: 'Tu equipo solo entra a cerrar',
      subtitle: 'Cero leads fríos al amanecer, todo organizado en tu panel.',
      metric: '100%',
      visualType: 'flow_zoom',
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
  bgAudioDataUri: null,
  whooshDataUri: null,
  popDataUri: null,
  durationInFrames: 240,
  fps: REEL_FPS,
};
