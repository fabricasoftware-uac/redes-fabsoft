import { BRAND_KIT, buildBrandContextPrompt, buildCurrentDateContext } from '../config/brandKit.js';
import {
  getRecentIdeaTitles,
  saveIdeaSuggestions,
  type IdeaSuggestion,
} from '../db/ideasRepository.js';
import { getRecentTopics } from '../db/postsRepository.js';
import {
  escapeHtml,
  type InlineKeyboardMarkup,
} from '../telegram/telegramClient.js';
import { getAIProvider, type AIProvider } from './provider.js';
import { trendsOutputSchema, type TrendsOutput } from './schemas.js';

export interface RunTrendsAgentInput {
  focus: string | null;
  recentTopics: string[];
}

const NUMBER_EMOJIS = ['1️⃣', '2️⃣', '3️⃣', '4️⃣'] as const;

const SYSTEM_INSTRUCTION = `Eres el radar de viralidad, cultura pop y estratega editorial de FabSoft (fabsoft.app).
Tu misión NO es proponer noticias técnicas secas ni comunicados aburridos, sino detectar 4 ideas de ALTO ALCANCE VIRAL que conecten TENDENCIAS ACTUALES Y CULTURA POP con SOFTWARE, IA Y AUTOMATIZACIÓN:
- Lanzamientos masivos de videojuegos (ej. GTA 6 aplicado a arquitectura de software, optimización de rendimiento, motores gráficos o IA)
- Fenómenos virales de internet, memes inteligentes, series, películas o deportes que están explotando en conversación global
- Polémicas y debates virales sobre IA vs. humanos, el futuro del trabajo dev o productividad real con agentes
- Casos llamativos y concretos de automatización de negocio (ej. "Cómo un agente IA agenda citas 24/7 mientras duermes", recepción inteligente por WhatsApp, ahorro brutal de horas operativas)

${buildBrandContextPrompt()}

FORMATO DE RESPUESTA:
Devuelve EXCLUSIVAMENTE un objeto JSON válido con esta estructura exacta:
{
  "ideas": [
    {
      "title": "Título viral, gancho inmediato y concreto (máximo 110 caracteres)",
      "pillar": "educacion" | "tendencias" | "productos" | "noticias" | "proceso" | "inspiracion",
      "angle": "Ángulo específico de FabSoft: cómo conectar la tendencia viral/cultura pop con software, IA o automatización real para negocios o devs (máx. 200 caracteres, 1-2 frases directas, sin URLs)",
      "whyTrending": "Por qué este fenómeno está rompiendo redes ahora mismo y dispara comentarios/compartidos (máx. 200 caracteres, 1-2 frases directas, sin URLs ni citas)"
    }
  ]
}

REGLAS CRÍTICAS:
1. Devuelve EXACTAMENTE 4 ideas en el arreglo "ideas".
2. Al menos 2 ideas deben engancharse a cultura pop, videojuegos, cine/series, deportes o debates virales de IA vs. humanos; y al menos 1 a un caso llamativo de automatización/flujo IA para negocios.
3. PROHIBIDO mencionar ciudades, municipios ni sedes específicas (NUNCA mencionar Popayán, Garzón, Cauca ni Huila).
4. Todo en español natural de Latinoamérica, fresco, memorable y sin humo corporativo.
5. Evita repetir cualquier tema de la lista de temas recientes.`;

export async function runTrendsAgent(
  provider: AIProvider,
  input: RunTrendsAgentInput
): Promise<TrendsOutput> {
  const recentBlock =
    input.recentTopics.length > 0
      ? `TEMAS RECIENTES A EVITAR:\n${input.recentTopics.map((t) => `- ${t}`).join('\n')}`
      : 'TEMAS RECIENTES A EVITAR: Ninguno todavía.';

  const focusBlock = input.focus
    ? `ENFOQUE SOLICITADO POR EL EQUIPO:\n"${input.focus}"\nPrioriza tendencias virales y cultura pop actuales conectadas con este enfoque.`
    : 'ENFOQUE: Radar viral de cultura pop (videojuegos como GTA 6, cine/series, memes tech), debates virales de IA vs. humanos y casos llamativos de automatización para negocios.';

  const userPrompt = `${buildCurrentDateContext()}\n\n${focusBlock}\n\n${recentBlock}\n\nPropón 4 ideas frescas y actuales.`;

  return provider.generateJson({
    systemInstruction: SYSTEM_INSTRUCTION,
    userPrompt,
    schema: trendsOutputSchema,
    temperature: 0.85,
    useWebSearch: true,
  });
}

export async function generateAndSaveTrendIdeas(
  focus: string | null,
  provider: AIProvider = getAIProvider()
): Promise<IdeaSuggestion[]> {
  const [recentPosts, recentIdeas] = await Promise.all([
    getRecentTopics(15),
    getRecentIdeaTitles(20),
  ]);

  const recentTopics = [...recentPosts, ...recentIdeas];
  const output = await runTrendsAgent(provider, { focus, recentTopics });

  return saveIdeaSuggestions(
    output.ideas.map((item) => ({
      title: item.title,
      pillar: item.pillar,
      angle: item.angle,
      whyTrending: item.whyTrending,
    }))
  );
}

export function formatTrendsMessage(
  ideas: IdeaSuggestion[],
  focus: string | null
): string {
  const header = focus
    ? `🔥 <b>Tendencias FabSoft</b> · <i>${escapeHtml(focus)}</i>`
    : '🔥 <b>4 Tendencias Frescas para FabSoft</b>';

  const blocks = ideas.map((idea, index) => {
    const num = NUMBER_EMOJIS[index] ?? `${index + 1}.`;
    const pillarLabel = BRAND_KIT.pillars[idea.pillar]?.label ?? idea.pillar;
    return [
      `${num} <b>${escapeHtml(idea.title)}</b>`,
      `🏷 <i>${escapeHtml(pillarLabel)}</i>`,
      `📈 <b>Por qué es tendencia:</b> ${escapeHtml(idea.whyTrending)}`,
      `🎯 <b>Ángulo FabSoft:</b> ${escapeHtml(idea.angle)}`,
    ].join('\n');
  });

  return [
    header,
    '',
    ...blocks.flatMap((block, idx) => (idx === 0 ? [block] : ['', block])),
    '',
    '👇 <i>Elige una idea para generar automáticamente el post completo (copy + arte 4:5):</i>',
  ].join('\n');
}

export function buildTrendsKeyboard(
  ideas: IdeaSuggestion[]
): InlineKeyboardMarkup {
  const row1 = ideas.slice(0, 2).map((idea, i) => ({
    text: `${NUMBER_EMOJIS[i]} Generar #${i + 1}`,
    callback_data: `pick_idea:${idea.id}`,
  }));

  const row2 = ideas.slice(2, 4).map((idea, i) => ({
    text: `${NUMBER_EMOJIS[i + 2]} Generar #${i + 3}`,
    callback_data: `pick_idea:${idea.id}`,
  }));

  const inline_keyboard = [
    ...(row1.length > 0 ? [row1] : []),
    ...(row2.length > 0 ? [row2] : []),
    [{ text: '🔄 Nuevas tendencias', callback_data: 'refresh_trends' }],
  ];

  return { inline_keyboard };
}
