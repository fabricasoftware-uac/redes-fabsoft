import { describe, expect, it } from 'vitest';
import {
  artDirectorOutputSchema,
  carouselOutputSchema,
  copywriterOutputSchema,
  recordingIdeaOutputSchema,
  reelScriptSchema,
  trendsOutputSchema,
} from '../src/ai/schemas.js';

const validCopywriterPayload = {
  topic: 'Arquitectura limpia en microservicios Node.js',
  pillar: 'educacion',
  audience: 'comunidad_dev',
  toneMode: 'educativo',
  template: 'dev_tip_card',
  headline: 'Desacopla tu dominio antes de escalar',
  subheadline: 'Separar reglas de negocio de infraestructura evita reescrituras costosas.',
  caption:
    'Cuando tu lógica de negocio depende directamente del framework o la base de datos, cada cambio se vuelve riesgoso. Empieza con puertos y adaptadores simples.',
  hashtags: ['FabSoft', '#TypeScript', 'arquitectura limpia', '#NodeJS'],
  visualConcept: 'Tarjeta limpia con diagrama minimalista de capas en azul eléctrico.',
};

describe('copywriterOutputSchema', () => {
  it('accepts a valid payload, applies default highlightPhrase and normalizes hashtags', () => {
    const parsed = copywriterOutputSchema.parse(validCopywriterPayload);

    expect(parsed.pillar).toBe('educacion');
    expect(parsed.template).toBe('dev_tip_card');
    expect(parsed.highlightPhrase).toBeNull();
    expect(parsed.hashtags).toEqual([
      '#FabSoft',
      '#TypeScript',
      '#arquitecturalimpia',
      '#NodeJS',
    ]);
  });

  it('accepts an explicit highlightPhrase within length limits', () => {
    const parsed = copywriterOutputSchema.parse({
      ...validCopywriterPayload,
      highlightPhrase: 'Desacopla tu dominio',
    });

    expect(parsed.highlightPhrase).toBe('Desacopla tu dominio');
    expect(parsed.workflowSteps).toEqual([]);
  });

  it('accepts pop_culture_3d and workflow_diagram templates with valid workflowSteps', () => {
    const popParsed = copywriterOutputSchema.parse({
      ...validCopywriterPayload,
      template: 'pop_culture_3d',
      pillar: 'tendencias',
      headline: 'Lo que GTA 6 enseña sobre optimización e IA',
      highlightPhrase: 'IA',
    });
    expect(popParsed.template).toBe('pop_culture_3d');
    expect(popParsed.workflowSteps).toEqual([]);

    const workflowParsed = copywriterOutputSchema.parse({
      ...validCopywriterPayload,
      template: 'workflow_diagram',
      pillar: 'productos',
      workflowSteps: [
        { number: '01', title: 'Mensaje en WhatsApp', detail: 'Recepción automática 24/7.' },
        { number: '02', title: 'IA con memoria', detail: 'Clasifica y responde en segundos.' },
        { number: '03', title: 'Agenda confirmada', detail: 'Reserva en calendario y notifica.' },
      ],
    });
    expect(workflowParsed.template).toBe('workflow_diagram');
    expect(workflowParsed.workflowSteps).toHaveLength(3);
    expect(workflowParsed.workflowSteps[0]?.number).toBe('01');
  });

  it('rejects more than 4 workflowSteps or invalid step fields', () => {
    expect(
      copywriterOutputSchema.safeParse({
        ...validCopywriterPayload,
        template: 'workflow_diagram',
        workflowSteps: [
          { number: '01', title: 'Paso 1', detail: 'Detalle válido del paso 1' },
          { number: '02', title: 'Paso 2', detail: 'Detalle válido del paso 2' },
          { number: '03', title: 'Paso 3', detail: 'Detalle válido del paso 3' },
          { number: '04', title: 'Paso 4', detail: 'Detalle válido del paso 4' },
          { number: '05', title: 'Paso 5', detail: 'Detalle extra no permitido' },
        ],
      }).success
    ).toBe(false);

    expect(
      copywriterOutputSchema.safeParse({
        ...validCopywriterPayload,
        template: 'workflow_diagram',
        workflowSteps: [{ number: '01', title: 'Ok', detail: 'Crt' }],
      }).success
    ).toBe(false);
  });

  it('rejects invalid enum values for pillar, audience, toneMode or template', () => {
    expect(
      copywriterOutputSchema.safeParse({
        ...validCopywriterPayload,
        pillar: 'ventas_directas',
      }).success
    ).toBe(false);

    expect(
      copywriterOutputSchema.safeParse({
        ...validCopywriterPayload,
        audience: 'general',
      }).success
    ).toBe(false);

    expect(
      copywriterOutputSchema.safeParse({
        ...validCopywriterPayload,
        toneMode: 'informal',
      }).success
    ).toBe(false);

    expect(
      copywriterOutputSchema.safeParse({
        ...validCopywriterPayload,
        template: 'neon_cyberpunk',
      }).success
    ).toBe(false);
  });

  it('rejects headlines, captions and hashtags outside allowed bounds', () => {
    expect(
      copywriterOutputSchema.safeParse({
        ...validCopywriterPayload,
        headline: 'Hi',
      }).success
    ).toBe(false);

    expect(
      copywriterOutputSchema.safeParse({
        ...validCopywriterPayload,
        headline: 'A'.repeat(111),
      }).success
    ).toBe(false);

    expect(
      copywriterOutputSchema.safeParse({
        ...validCopywriterPayload,
        caption: 'Demasiado corto',
      }).success
    ).toBe(false);

    expect(
      copywriterOutputSchema.safeParse({
        ...validCopywriterPayload,
        hashtags: ['#Uno', '#Dos'],
      }).success
    ).toBe(false);

    expect(
      copywriterOutputSchema.safeParse({
        ...validCopywriterPayload,
        hashtags: Array.from({ length: 13 }, (_, i) => `#Tag${i}`),
      }).success
    ).toBe(false);
  });
});

describe('artDirectorOutputSchema', () => {
  it('accepts valid payloads with and without AI background', () => {
    const withBg = artDirectorOutputSchema.parse({
      needsAiBackground: true,
      imagePrompt: 'Minimalist dark blue glass geometric nodes with electric cyan glow',
      accentLabel: 'TENDENCIAS IA',
    });
    expect(withBg.needsAiBackground).toBe(true);
    expect(withBg.imagePrompt).toContain('glass geometric');

    const withoutBg = artDirectorOutputSchema.parse({
      needsAiBackground: false,
      imagePrompt: null,
      accentLabel: 'EDUCACIÓN',
    });
    expect(withoutBg.needsAiBackground).toBe(false);
    expect(withoutBg.imagePrompt).toBeNull();
  });

  it('rejects invalid accentLabel, oversized imagePrompt or non-boolean flag', () => {
    expect(
      artDirectorOutputSchema.safeParse({
        needsAiBackground: 'yes',
        imagePrompt: null,
        accentLabel: 'DEV',
      }).success
    ).toBe(false);

    expect(
      artDirectorOutputSchema.safeParse({
        needsAiBackground: false,
        imagePrompt: null,
        accentLabel: 'A',
      }).success
    ).toBe(false);

    expect(
      artDirectorOutputSchema.safeParse({
        needsAiBackground: true,
        imagePrompt: 'X'.repeat(1201),
        accentLabel: 'TENDENCIAS',
      }).success
    ).toBe(false);
  });
});

describe('trendsOutputSchema', () => {
  const validTrendIdea = {
    title: 'Agentes de IA para atención en WhatsApp B2B',
    pillar: 'tendencias' as const,
    angle: 'Cómo SpartanBot automatiza agendamiento y ventas 24/7 para pymes en LATAM.',
    whyTrending: 'Creciente adopción de asistentes autónomos en comercios y clínicas locales.',
  };

  it('accepts exactly 4 valid trend ideas', () => {
    const parsed = trendsOutputSchema.parse({
      ideas: [
        validTrendIdea,
        { ...validTrendIdea, title: 'PWAs offline-first para restaurantes', pillar: 'productos' },
        { ...validTrendIdea, title: 'Arquitectura limpia con TypeScript', pillar: 'educacion' },
        { ...validTrendIdea, title: 'Construir una startup desde Popayán', pillar: 'proceso' },
      ],
    });

    expect(parsed.ideas).toHaveLength(4);
    expect(parsed.ideas[0]?.pillar).toBe('tendencias');
  });

  it('rejects fewer or more than 4 ideas or invalid pillars', () => {
    expect(
      trendsOutputSchema.safeParse({ ideas: [validTrendIdea, validTrendIdea] }).success
    ).toBe(false);

    expect(
      trendsOutputSchema.safeParse({
        ideas: [
          validTrendIdea,
          validTrendIdea,
          validTrendIdea,
          { ...validTrendIdea, pillar: 'otro_pilar' },
        ],
      }).success
    ).toBe(false);
  });
});

describe('recordingIdeaOutputSchema', () => {
  const validRecordingPayload = {
    mode: 'oficina' as const,
    title: 'Cómo entregamos una versión funcional cada viernes',
    durationSeconds: 35,
    hook: '¿Pagaste por software y llevas 3 meses sin ver nada funcionando?',
    scriptSteps: [
      'Socio 1 frente a la pizarra explica el problema de los proyectos interminables.',
      'Socio 2 gira la cámara al monitor mostrando un deploy real en staging.',
      'Ambos cierran explicando el método de entregas semanales de FabSoft.',
    ],
    filmingTip: 'Grabar con luz natural cerca a la ventana en Emprendelab, plano medio dinámico.',
    cta: 'Agenda un diagnóstico gratis en fabsoft.app.',
  };

  it('accepts valid oficina and virtual_duo recording ideas', () => {
    const oficina = recordingIdeaOutputSchema.parse(validRecordingPayload);
    expect(oficina.mode).toBe('oficina');
    expect(oficina.scriptSteps).toHaveLength(3);

    const virtual = recordingIdeaOutputSchema.parse({
      ...validRecordingPayload,
      mode: 'virtual_duo',
      durationSeconds: '45',
      scriptSteps: [...validRecordingPayload.scriptSteps, 'Cierre con pantalla compartida.'],
    });
    expect(virtual.mode).toBe('virtual_duo');
    expect(virtual.durationSeconds).toBe(45);
    expect(virtual.scriptSteps).toHaveLength(4);
  });

  it('rejects invalid mode, duration out of bounds or wrong scriptSteps count', () => {
    expect(
      recordingIdeaOutputSchema.safeParse({
        ...validRecordingPayload,
        mode: 'estudio_tv',
      }).success
    ).toBe(false);

    expect(
      recordingIdeaOutputSchema.safeParse({
        ...validRecordingPayload,
        durationSeconds: 10,
      }).success
    ).toBe(false);

    expect(
      recordingIdeaOutputSchema.safeParse({
        ...validRecordingPayload,
        scriptSteps: ['Solo un paso muy corto', 'Y otro paso corto'],
      }).success
    ).toBe(false);

    expect(
      recordingIdeaOutputSchema.safeParse({
        ...validRecordingPayload,
        scriptSteps: [
          'Paso 1 concreto',
          'Paso 2 concreto',
          'Paso 3 concreto',
          'Paso 4 concreto',
          'Paso 5 concreto',
          'Paso 6 extra',
        ],
      }).success
    ).toBe(false);
  });
});

describe('carouselOutputSchema', () => {
  const validCarouselPayload = {
    topic: '3 fricciones que frenan las ventas en la web de tu negocio',
    pillar: 'productos' as const,
    audience: 'b2b' as const,
    toneMode: 'empresarial' as const,
    coverHeadline: 'Tu web podría estar perdiendo clientes desde el celular',
    coverHighlight: 'perdiendo clientes',
    coverSubtitle: '3 ajustes técnicos concretos para convertir visitas en mensajes de WhatsApp.',
    slides: [
      {
        number: '01' as const,
        highlight: 'Menús PDF eternos',
        heading: 'Nadie hace zoom en un PDF de 8 MB desde datos móviles',
        body: 'Un catálogo web ligero carga en menos de 2 segundos y permite pedir sin fricción desde cualquier celular.',
      },
      {
        number: '02' as const,
        highlight: 'Velocidad real',
        heading: 'Cada segundo extra de carga reduce tu tasa de contacto',
        body: 'Optimizar imágenes, caché y Core Web Vitals hace que el cliente llegue al botón de acción antes de cerrar la pestaña.',
      },
      {
        number: '03' as const,
        highlight: 'Flujo directo a WhatsApp',
        heading: 'Elimina formularios largos cuando el cliente ya quiere preguntar',
        body: 'Un botón claro con mensaje prellenado acelera la conversación y multiplica las consultas reales.',
      },
    ],
    closingHeadline: 'Un gran negocio merece una web a su altura',
    closingBody:
      'En FabSoft diseñamos y construimos plataformas rápidas desde Popayán y Garzón, con entregas reales cada semana.',
    closingCta: '¿Qué negocio local te gustaría que auditemos? Coméntalo o escríbenos al DM.',
    caption:
      'Muchos negocios locales tienen un producto increíble, pero su web se quedó atrás en experiencia móvil. Desliza para ver 3 puntos clave que revisamos en cada auditoría.',
    hashtags: [
      'FabSoft',
      '#Popayán',
      'Desarrollo Web',
      '#UIUXDesign',
      '#EmprendedoresColombia',
    ],
  };

  it('accepts a valid 5-slide carousel payload and normalizes hashtags', () => {
    const parsed = carouselOutputSchema.parse(validCarouselPayload);

    expect(parsed.slides).toHaveLength(3);
    expect(parsed.coverHighlight).toBe('perdiendo clientes');
    expect(parsed.hashtags).toEqual([
      '#FabSoft',
      '#Popayán',
      '#DesarrolloWeb',
      '#UIUXDesign',
      '#EmprendedoresColombia',
    ]);
  });

  it('defaults coverHighlight to null when omitted', () => {
    const { coverHighlight: _ignored, ...withoutHighlight } = validCarouselPayload;
    const parsed = carouselOutputSchema.parse(withoutHighlight);
    expect(parsed.coverHighlight).toBeNull();
  });

  it('rejects fewer than 3 slides, invalid slide numbers, or hashtag count outside 5-8', () => {
    expect(
      carouselOutputSchema.safeParse({
        ...validCarouselPayload,
        slides: validCarouselPayload.slides.slice(0, 2),
      }).success
    ).toBe(false);

    expect(
      carouselOutputSchema.safeParse({
        ...validCarouselPayload,
        slides: [
          ...validCarouselPayload.slides.slice(0, 2),
          { ...validCarouselPayload.slides[2], number: '99' },
        ],
      }).success
    ).toBe(false);

    expect(
      carouselOutputSchema.safeParse({
        ...validCarouselPayload,
        hashtags: ['#Uno', '#Dos', '#Tres', '#Cuatro'],
      }).success
    ).toBe(false);

    expect(
      carouselOutputSchema.safeParse({
        ...validCarouselPayload,
        hashtags: Array.from({ length: 9 }, (_, i) => `#Tag${i}`),
      }).success
    ).toBe(false);
  });
});

describe('reelScriptSchema', () => {
  const validReelPayload = {
    topic: 'Cómo SpartanBot automatiza ventas en WhatsApp 24/7',
    pillar: 'productos' as const,
    audience: 'b2b' as const,
    toneMode: 'empresarial' as const,
    theme: 'reel_dark_pipeline' as const,
    topTitle: 'Tu WhatsApp vendiendo 24/7 con IA',
    highlightWord: 'IA',
    narration:
      '¿Sabías que la mayoría de clientes se enfrían cuando nadie les responde en cinco minutos? Mientras tu equipo descansa, un flujo conectado con inteligencia artificial recibe el mensaje en WhatsApp, entiende exactamente qué servicio o producto busca la persona, consulta tu disponibilidad real en calendario y agenda la cita automáticamente sin respuestas robóticas ni errores humanos. Además guarda el historial del cliente, envía recordatorios antes de la cita y deja un resumen listo cada mañana. Así no pierdes ni un solo prospecto por demoras. Comenta FLUJO si quieres ver cómo diseñamos esta arquitectura en FabSoft.',
    scenes: [
      {
        step: '01',
        badge: 'TRIGGER',
        title: 'Mensaje en WhatsApp',
        subtitle: 'El cliente escribe fuera de horario pidiendo información.',
        metric: '< 1s',
      },
      {
        step: '02',
        badge: 'IA + MEMORIA',
        title: 'Agente analiza contexto',
        subtitle: 'Consulta catálogo real y responde con tono natural.',
        metric: '24/7',
      },
      {
        step: '03',
        badge: 'ACCION',
        title: 'Agenda automatizada',
        subtitle: 'Confirma horario en calendario y envía resumen.',
        metric: '+3x',
      },
      {
        step: '04',
        badge: 'RESULTADO',
        title: 'Leads listos para cerrar',
        subtitle: 'Tu equipo ahorra horas y vende sin fricción.',
        metric: '100%',
      },
    ],
    ctaText: 'Comenta FLUJO para ver la arquitectura',
    caption:
      'Responder tarde cuesta ventas reales todos los días. Así conectamos WhatsApp, IA con contexto y calendario en un flujo que trabaja 24/7.',
    hashtags: [
      'FabSoft',
      '#AutomatizacionIA',
      'WhatsApp Business',
      '#NegociosDigitales',
      '#SoftwareEngineering',
    ],
  };

  it('accepts valid reel_dark_pipeline and reel_light_workflow scripts and normalizes hashtags', () => {
    const dark = reelScriptSchema.parse(validReelPayload);
    expect(dark.theme).toBe('reel_dark_pipeline');
    expect(dark.scenes).toHaveLength(4);
    expect(dark.hashtags).toEqual([
      '#FabSoft',
      '#AutomatizacionIA',
      '#WhatsAppBusiness',
      '#NegociosDigitales',
      '#SoftwareEngineering',
    ]);

    const { highlightWord: _omitted, ...withoutHighlight } = validReelPayload;
    const light = reelScriptSchema.parse({
      ...withoutHighlight,
      theme: 'reel_light_workflow',
      scenes: [
        ...validReelPayload.scenes,
        {
          step: '05',
          badge: 'CONTROL',
          title: 'Panel en tiempo real',
          subtitle: 'Métricas claras de conversión y soporte continuo.',
        },
      ],
    });
    expect(light.theme).toBe('reel_light_workflow');
    expect(light.highlightWord).toBeNull();
    expect(light.scenes).toHaveLength(5);
  });

  it('rejects invalid theme, short narration, wrong scene count or invalid hashtags', () => {
    expect(
      reelScriptSchema.safeParse({
        ...validReelPayload,
        theme: 'reel_neon_matrix',
      }).success
    ).toBe(false);

    expect(
      reelScriptSchema.safeParse({
        ...validReelPayload,
        narration: 'Muy corto para ser un Reel.',
      }).success
    ).toBe(false);

    expect(
      reelScriptSchema.safeParse({
        ...validReelPayload,
        scenes: validReelPayload.scenes.slice(0, 3),
      }).success
    ).toBe(false);

    expect(
      reelScriptSchema.safeParse({
        ...validReelPayload,
        hashtags: ['#Solo', '#Tres', '#Tags'],
      }).success
    ).toBe(false);
  });
});
