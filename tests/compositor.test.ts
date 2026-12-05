import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import {
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  composeCarouselSlides,
  composePostImage,
} from '../src/media/compositor.js';

const MAX_INSTAGRAM_BYTES = 8 * 1024 * 1024;

async function assertValidInstagramJpeg(buffer: Buffer): Promise<void> {
  expect(Buffer.isBuffer(buffer)).toBe(true);
  expect(buffer.byteLength).toBeGreaterThan(10_000);
  expect(buffer.byteLength).toBeLessThan(MAX_INSTAGRAM_BYTES);

  const metadata = await sharp(buffer).metadata();
  expect(metadata.format).toBe('jpeg');
  expect(metadata.space).toBe('srgb');
  expect(metadata.width).toBe(CANVAS_WIDTH);
  expect(metadata.height).toBe(CANVAS_HEIGHT);
}

describe('composePostImage (Satori + Resvg + Sharp)', () => {
  it('renders dark_tech_hero without AI background as 1080x1350 sRGB JPEG < 8 MB', async () => {
    const buffer = await composePostImage({
      template: 'dark_tech_hero',
      pillar: 'tendencias',
      headline: 'Software a medida que escala con tu operación',
      subheadline:
        'Diseñamos plataformas web, móviles y automatizaciones con IA listas para producción.',
      accentLabel: 'TENDENCIAS',
    });

    await assertValidInstagramJpeg(buffer);
  }, 15_000);

  it('renders dark_tech_hero with an AI background buffer as 1080x1350 sRGB JPEG < 8 MB', async () => {
    const syntheticBg = await sharp({
      create: {
        width: 1024,
        height: 1024,
        channels: 3,
        background: { r: 6, g: 24, b: 64 },
      },
    })
      .png()
      .toBuffer();

    const buffer = await composePostImage({
      template: 'dark_tech_hero',
      pillar: 'productos',
      headline: 'Lanza tu producto digital sin deuda técnica',
      subheadline: 'Arquitectura modular, CI/CD y observabilidad desde el día uno.',
      accentLabel: 'PRODUCTOS',
      aiBackgroundBuffer: syntheticBg,
    });

    await assertValidInstagramJpeg(buffer);
  }, 15_000);

  it('renders editorial_light with highlightPhrase as 1080x1350 sRGB JPEG < 8 MB', async () => {
    const buffer = await composePostImage({
      template: 'editorial_light',
      pillar: 'proceso',
      headline: 'Por qué entregamos valor real cada semana',
      highlightPhrase: 'valor real',
      subheadline:
        'Sprints cortos, pruebas automatizadas y visibilidad total para tu equipo directivo.',
      accentLabel: 'PROCESO',
    });

    await assertValidInstagramJpeg(buffer);
  }, 15_000);

  it('renders dev_tip_card with and without card image as 1080x1350 sRGB JPEG < 8 MB', async () => {
    const bufferWithoutBg = await composePostImage({
      template: 'dev_tip_card',
      pillar: 'educacion',
      headline: 'Valida tus contratos con Zod en los bordes',
      highlightPhrase: 'Zod',
      subheadline:
        'Evita errores silenciosos en producción validando webhooks y respuestas de LLMs.',
      accentLabel: 'DEV TIP',
    });

    await assertValidInstagramJpeg(bufferWithoutBg);

    const syntheticCard = await sharp({
      create: {
        width: 944,
        height: 540,
        channels: 3,
        background: { r: 0, g: 82, b: 255 },
      },
    })
      .jpeg()
      .toBuffer();

    const bufferWithBg = await composePostImage({
      template: 'dev_tip_card',
      pillar: 'educacion',
      headline: 'Idempotencia atómica en PostgreSQL',
      subheadline: 'Usa UPDATE ... WHERE status = ... RETURNING * para evitar duplicados.',
      accentLabel: 'ARQUITECTURA',
      aiBackgroundBuffer: syntheticCard,
    });

    await assertValidInstagramJpeg(bufferWithBg);
  }, 15_000);

  it('renders pop_culture_3d with and without AI illustration as 1080x1350 sRGB JPEG < 8 MB', async () => {
    const bufferWithoutIllustration = await composePostImage({
      template: 'pop_culture_3d',
      pillar: 'tendencias',
      headline: 'CÓMO SEGUIR SIENDO HUMANO EN LA ERA DE LA IA',
      highlightPhrase: 'IA',
      subheadline: 'Tendencias virales aplicadas a ingeniería de software real.',
    });

    await assertValidInstagramJpeg(bufferWithoutIllustration);

    const synthetic3d = await sharp({
      create: {
        width: 1024,
        height: 1024,
        channels: 3,
        background: { r: 255, g: 255, b: 255 },
      },
    })
      .png()
      .toBuffer();

    const bufferWithIllustration = await composePostImage({
      template: 'pop_culture_3d',
      pillar: 'tendencias',
      headline: 'LO QUE GTA 6 ENSEÑA SOBRE ARQUITECTURA',
      subheadline: null,
      aiBackgroundBuffer: synthetic3d,
    });

    await assertValidInstagramJpeg(bufferWithIllustration);
  }, 15_000);

  it('renders workflow_diagram with 3 and 4 workflow steps as 1080x1350 sRGB JPEG < 8 MB', async () => {
    const buffer3Steps = await composePostImage({
      template: 'workflow_diagram',
      pillar: 'productos',
      headline: 'Tu agente IA agendando citas 24/7',
      highlightPhrase: 'agendando citas 24/7',
      subheadline: 'Flujo completo de WhatsApp a calendario sin intervención manual.',
      accentLabel: 'FLUJO AUTOMATIZADO',
      workflowSteps: [
        {
          number: '01',
          title: 'Mensaje en WhatsApp',
          detail: 'El cliente escribe a cualquier hora y recibe atención instantánea.',
        },
        {
          number: '02',
          title: 'Agente IA con memoria',
          detail: 'Califica la consulta y revisa disponibilidad real.',
        },
        {
          number: '03',
          title: 'Agenda confirmada',
          detail: 'Bloquea el horario y notifica al equipo automáticamente.',
        },
      ],
    });

    await assertValidInstagramJpeg(buffer3Steps);

    const buffer4Steps = await composePostImage({
      template: 'workflow_diagram',
      pillar: 'productos',
      headline: 'Cómo SpartanBot convierte chats en ventas',
      subheadline: '4 pasos automatizados de punta a punta.',
      workflowSteps: [
        { number: '01', title: 'Entrada WhatsApp', detail: 'Recepción inmediata 24/7 sin filas.' },
        { number: '02', title: 'Clasificación IA', detail: 'Detecta intención y presupuesto.' },
        { number: '03', title: 'Reserva directa', detail: 'Sincroniza agenda y envía confirmación.' },
        { number: '04', title: 'Seguimiento CRM', detail: 'Registra métricas y alertas en el panel.' },
      ],
    });

    await assertValidInstagramJpeg(buffer4Steps);
  }, 15_000);
});

describe('composeCarouselSlides (5-slide 30X x FabSoft)', () => {
  const sampleCarousel = {
    topic: '3 errores de rendimiento web en negocios locales',
    pillar: 'educacion' as const,
    audience: 'b2b' as const,
    toneMode: 'educativo' as const,
    coverHeadline: '3 detalles que hacen lenta tu web en celular',
    coverHighlight: 'lenta tu web',
    coverSubtitle: 'Guía rápida Mobile First para convertir visitas en mensajes reales.',
    slides: [
      {
        number: '01' as const,
        highlight: 'Imágenes sin comprimir',
        heading: 'Subir fotos de 6 MB directo desde la cámara frena todo',
        body: 'Convierte tus recursos a WebP o JPEG optimizado y ajusta el tamaño real al contenedor móvil.',
      },
      {
        number: '02' as const,
        highlight: 'Menús en PDF pesado',
        heading: 'Obligar a descargar un archivo rompe la experiencia táctil',
        body: 'Una vista web responsiva carga al instante y permite buscar o escribir a WhatsApp en un toque.',
      },
      {
        number: '03' as const,
        highlight: 'Sin botón directo',
        heading: 'Si el cliente busca tu contacto por 20 segundos, se va',
        body: 'Ubica un llamado a la acción claro en el primer pantallazo con mensaje prellenado.',
      },
    ],
    closingHeadline: 'Pequeños ajustes técnicos, gran impacto en ventas',
    closingBody:
      'Construimos interfaces rápidas y código propio cada semana desde Popayán y Garzón.',
    closingCta: 'Guarda este carrusel o envíanos tu web por DM para revisarla juntos.',
    caption:
      'La mayoría de tus clientes te visitan desde el celular con datos móviles. Revisa estos 3 puntos hoy mismo.',
    hashtags: [
      '#FabSoft',
      '#Popayán',
      '#DesarrolloWeb',
      '#UIUXDesign',
      '#EmprendedoresColombia',
    ],
  };

  it('renders 5 valid 1080x1350 sRGB JPEGs in educativo (light cover) mode', async () => {
    const buffers = await composeCarouselSlides(sampleCarousel);
    expect(buffers).toHaveLength(5);

    for (const buf of buffers) {
      await assertValidInstagramJpeg(buf);
    }
  }, 25_000);

  it('renders 5 valid 1080x1350 sRGB JPEGs in empresarial (dark cover) mode', async () => {
    const buffers = await composeCarouselSlides({
      ...sampleCarousel,
      toneMode: 'empresarial',
    });
    expect(buffers).toHaveLength(5);

    for (const buf of buffers) {
      await assertValidInstagramJpeg(buf);
    }
  }, 25_000);
});
