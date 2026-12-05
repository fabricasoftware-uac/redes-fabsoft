import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import {
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  composePostImage,
  type ComposePostImageInput,
} from '../media/compositor.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUTPUT_DIR = path.resolve(__dirname, '../../preview-output');

const SAMPLES: Array<{ filename: string; input: ComposePostImageInput }> = [
  {
    filename: 'dark_tech_hero.jpg',
    input: {
      template: 'dark_tech_hero',
      pillar: 'productos',
      headline: 'Tu WhatsApp atendiendo y agendando 24/7 con IA',
      subheadline:
        'SpartanBot automatiza reservas, responde preguntas frecuentes y escala tus ventas sin perder el trato humano.',
      accentLabel: 'SPARTANBOT · IA',
      aiBackgroundBuffer: null,
    },
  },
  {
    filename: 'editorial_light.jpg',
    input: {
      template: 'editorial_light',
      pillar: 'proceso',
      headline: 'Empezamos FabSoft entre clases de Ingeniería de Software',
      subheadline:
        'Sin plantillas ni intermediarios: código 100% del cliente y una versión real funcionando cada viernes.',
      highlightPhrase: 'entre clases',
      accentLabel: 'BUILD IN PUBLIC',
      aiBackgroundBuffer: null,
    },
  },
  {
    filename: 'dev_tip_card.jpg',
    input: {
      template: 'dev_tip_card',
      pillar: 'educacion',
      headline: '3 errores de arquitectura que frenan tu primera app',
      subheadline:
        'Evita mezclar lógica de negocio en tus rutas y valida siempre tus contratos con Zod desde el día uno.',
      highlightPhrase: '3 errores de arquitectura',
      accentLabel: 'DEV TIP · ARQUITECTURA',
      aiBackgroundBuffer: null,
    },
  },
  {
    filename: 'pop_culture_3d.jpg',
    input: {
      template: 'pop_culture_3d',
      pillar: 'tendencias',
      headline: 'LO QUE GTA 6 ENSEÑA SOBRE ARQUITECTURA E IA',
      subheadline:
        'Mundial abierto sin pantallas de carga, NPCs con IA y optimización extrema aplicada a software real.',
      highlightPhrase: 'IA',
      accentLabel: 'CULTURA POP · IA',
      aiBackgroundBuffer: null,
    },
  },
  {
    filename: 'workflow_diagram.jpg',
    input: {
      template: 'workflow_diagram',
      pillar: 'productos',
      headline: 'Tu recepcionista IA agendando citas 24/7',
      subheadline:
        'Así funciona un flujo real en WhatsApp: memoria, respuesta inmediata y agenda sin perder clientes.',
      highlightPhrase: 'agendando citas 24/7',
      accentLabel: 'FLUJO AUTOMATIZADO',
      workflowSteps: [
        {
          number: '01',
          title: 'Cliente escribe por WhatsApp',
          detail: 'Pregunta precios, horarios o disponibilidad a cualquier hora del día.',
        },
        {
          number: '02',
          title: 'Agente IA responde con memoria',
          detail: 'Reconoce el contexto del paciente y resuelve dudas en menos de 3 segundos.',
        },
        {
          number: '03',
          title: 'Consulta y reserva en calendario',
          detail: 'Verifica cupos libres en tiempo real y agenda la cita sin cruces.',
        },
        {
          number: '04',
          title: 'Confirmación y recordatorio automático',
          detail: 'Envía confirmación al cliente y actualiza el panel del equipo.',
        },
      ],
      aiBackgroundBuffer: null,
    },
  },
];

async function main(): Promise<void> {
  await mkdir(OUTPUT_DIR, { recursive: true });

  console.log(`\nGenerating ${SAMPLES.length} local Instagram 4:5 (1080x1350) previews in ${OUTPUT_DIR}...\n`);

  for (const sample of SAMPLES) {
    const buffer = await composePostImage(sample.input);
    const outPath = path.join(OUTPUT_DIR, sample.filename);
    await writeFile(outPath, buffer);

    const meta = await sharp(buffer).metadata();
    const sizeKb = (buffer.byteLength / 1024).toFixed(1);

    if (
      meta.format !== 'jpeg' ||
      meta.width !== CANVAS_WIDTH ||
      meta.height !== CANVAS_HEIGHT ||
      meta.space !== 'srgb'
    ) {
      throw new Error(
        `Invalid image metadata for ${sample.filename}: ${JSON.stringify({
          format: meta.format,
          width: meta.width,
          height: meta.height,
          space: meta.space,
        })}`
      );
    }

    console.log(
      `✅ ${sample.filename} — ${meta.format.toUpperCase()} ${meta.width}x${meta.height} (${meta.space}) · ${sizeKb} KB`
    );
  }

  console.log(`\nAll ${SAMPLES.length} previews generated and verified successfully!\n`);
}

main().catch((err) => {
  console.error('[preview:local] Failed:', err);
  process.exit(1);
});
