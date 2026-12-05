import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Resvg } from '@resvg/resvg-js';
import satori, { type Font } from 'satori';
import sharp from 'sharp';
import type { CarouselOutput, CarouselSlide, WorkflowStep } from '../ai/schemas.js';
import { BRAND_KIT, type PillarKey, type TemplateKey } from '../config/brandKit.js';

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const LOGOS_DIR = path.resolve(__dirname, '../../logos');

export const CANVAS_WIDTH = 1080;
export const CANVAS_HEIGHT = 1350;
const MAX_INSTAGRAM_BYTES = 8 * 1024 * 1024; // 8 MB Meta Graph API limit

// Satori virtual DOM node shape (JSX-free)
interface SatoriNode {
  type: string;
  props: Record<string, unknown>;
}

function el(
  type: string,
  style: Record<string, unknown>,
  children?: SatoriNode | SatoriNode[] | string | null
): SatoriNode {
  const props: Record<string, unknown> = { style };
  if (children !== undefined && children !== null) {
    props.children = children;
  }
  return { type, props };
}

function imgEl(
  src: string,
  width: number,
  height: number,
  style: Record<string, unknown> = {}
): SatoriNode {
  return {
    type: 'img',
    props: {
      src,
      width,
      height,
      style: {
        width,
        height,
        ...style,
      },
    },
  };
}

let cachedFonts: Font[] | null = null;
let cachedLogos: {
  color: string;
  azul: string;
  negroProfile: string;
} | null = null;

async function loadFonts(): Promise<Font[]> {
  if (cachedFonts) return cachedFonts;

  const sgDir = path.dirname(require.resolve('@fontsource/space-grotesk/package.json'));
  const interDir = path.dirname(require.resolve('@fontsource/inter/package.json'));

  const [sg400, sg500, sg700, inter400, inter500, inter600, inter700] = await Promise.all([
    readFile(path.join(sgDir, 'files/space-grotesk-latin-400-normal.woff')),
    readFile(path.join(sgDir, 'files/space-grotesk-latin-500-normal.woff')),
    readFile(path.join(sgDir, 'files/space-grotesk-latin-700-normal.woff')),
    readFile(path.join(interDir, 'files/inter-latin-400-normal.woff')),
    readFile(path.join(interDir, 'files/inter-latin-500-normal.woff')),
    readFile(path.join(interDir, 'files/inter-latin-600-normal.woff')),
    readFile(path.join(interDir, 'files/inter-latin-700-normal.woff')),
  ]);

  cachedFonts = [
    { name: 'Space Grotesk', data: sg400, weight: 400, style: 'normal' },
    { name: 'Space Grotesk', data: sg500, weight: 500, style: 'normal' },
    { name: 'Space Grotesk', data: sg700, weight: 700, style: 'normal' },
    { name: 'Inter', data: inter400, weight: 400, style: 'normal' },
    { name: 'Inter', data: inter500, weight: 500, style: 'normal' },
    { name: 'Inter', data: inter600, weight: 600, style: 'normal' },
    { name: 'Inter', data: inter700, weight: 700, style: 'normal' },
  ];

  return cachedFonts;
}

async function loadLogos(): Promise<{
  color: string;
  azul: string;
  negroProfile: string;
}> {
  if (cachedLogos) return cachedLogos;

  const [colorBuf, azulBuf, negroBuf] = await Promise.all([
    readFile(path.join(LOGOS_DIR, 'logo_fabsoft_color.png')),
    readFile(path.join(LOGOS_DIR, 'logo_fabsoft_azul.png')),
    readFile(path.join(LOGOS_DIR, 'logo_fabsoft_negro_profile.png')),
  ]);

  cachedLogos = {
    color: `data:image/png;base64,${colorBuf.toString('base64')}`,
    azul: `data:image/png;base64,${azulBuf.toString('base64')}`,
    negroProfile: `data:image/png;base64,${negroBuf.toString('base64')}`,
  };

  return cachedLogos;
}

export interface ComposePostImageInput {
  template: TemplateKey;
  pillar: PillarKey;
  headline: string;
  subheadline: string | null;
  highlightPhrase?: string | null;
  accentLabel?: string;
  workflowSteps?: WorkflowStep[];
  aiBackgroundBuffer?: Buffer | null;
}

function splitByHighlight(
  headline: string,
  highlightPhrase?: string | null
): { before: string; highlight: string | null; after: string } {
  if (!highlightPhrase || highlightPhrase.trim().length === 0) {
    return { before: headline, highlight: null, after: '' };
  }
  const idx = headline.indexOf(highlightPhrase);
  if (idx === -1) {
    return { before: headline, highlight: null, after: '' };
  }
  return {
    before: headline.slice(0, idx),
    highlight: highlightPhrase,
    after: headline.slice(idx + highlightPhrase.length),
  };
}

function buildDarkTechHeroTree(
  input: ComposePostImageInput,
  logoColorUri: string,
  hasAiBackground: boolean
): SatoriNode {
  const { palette } = BRAND_KIT;
  const pillarInfo = BRAND_KIT.pillars[input.pillar];
  const label = (input.accentLabel ?? pillarInfo.label).toUpperCase();
  const headlineSize = input.headline.length > 48 ? 64 : input.headline.length > 32 ? 74 : 84;

  const rootBackground = hasAiBackground
    ? {
        backgroundImage:
          'linear-gradient(100deg, rgba(4,11,26,0.94) 0%, rgba(4,11,26,0.78) 54%, rgba(4,11,26,0.30) 100%)',
      }
    : {
        backgroundColor: palette.deepSpaceBlue,
        backgroundImage:
          'radial-gradient(circle at 85% 22%, rgba(0,82,255,0.44) 0%, rgba(18,130,255,0.14) 32%, rgba(4,11,26,0) 64%), radial-gradient(circle at 18% 88%, rgba(18,130,255,0.18) 0%, rgba(4,11,26,0) 50%)',
      };

  return el(
    'div',
    {
      display: 'flex',
      flexDirection: 'column',
      justifyContent: 'space-between',
      width: CANVAS_WIDTH,
      height: CANVAS_HEIGHT,
      padding: '76px 76px 72px 76px',
      fontFamily: 'Space Grotesk',
      position: 'relative',
      ...rootBackground,
    },
    [
      // Top bar: Official Logo left + Clean editorial index marker right (no generic AI pill)
      el(
        'div',
        {
          display: 'flex',
          flexDirection: 'row',
          justifyContent: 'space-between',
          alignItems: 'center',
          width: '100%',
          paddingBottom: 24,
          borderBottom: '1px solid rgba(245, 247, 250, 0.12)',
        },
        [
          imgEl(logoColorUri, 205, 52, { objectFit: 'contain' }),
          el(
            'div',
            {
              display: 'flex',
              flexDirection: 'row',
              alignItems: 'center',
              gap: 12,
            },
            [
              el('div', {
                display: 'flex',
                width: 8,
                height: 8,
                borderRadius: 999,
                backgroundColor: palette.orbitCyan,
              }),
              el(
                'div',
                {
                  display: 'flex',
                  color: '#CBD5E1',
                  fontFamily: 'Inter',
                  fontSize: 19,
                  fontWeight: 600,
                  letterSpacing: '0.16em',
                },
                `${pillarInfo.code} / ${label}`
              ),
            ]
          ),
        ]
      ),

      // Main typography block (left-aligned, editorial studio style)
      el(
        'div',
        {
          display: 'flex',
          flexDirection: 'column',
          maxWidth: 840,
          gap: 30,
        },
        [
          // Thin editorial accent line
          el('div', {
            display: 'flex',
            width: 72,
            height: 5,
            backgroundColor: palette.propulsionBlue,
          }),
          el(
            'div',
            {
              display: 'flex',
              color: palette.stellarWhite,
              fontFamily: 'Space Grotesk',
              fontSize: headlineSize,
              fontWeight: 700,
              lineHeight: 1.08,
              letterSpacing: '-0.025em',
            },
            input.headline
          ),
          ...(input.subheadline
            ? [
                el(
                  'div',
                  {
                    display: 'flex',
                    color: '#CBD5E1',
                    fontFamily: 'Inter',
                    fontSize: 32,
                    fontWeight: 400,
                    lineHeight: 1.42,
                    maxWidth: 740,
                  },
                  input.subheadline
                ),
              ]
            : []),
        ]
      ),

      // Footer bar (clean editorial typography, no pill)
      el(
        'div',
        {
          display: 'flex',
          flexDirection: 'row',
          justifyContent: 'space-between',
          alignItems: 'center',
          width: '100%',
          paddingTop: 28,
          borderTop: '1px solid rgba(245, 247, 250, 0.14)',
        },
        [
          el(
            'div',
            {
              display: 'flex',
              color: palette.stellarWhite,
              fontFamily: 'Inter',
              fontSize: 22,
              fontWeight: 600,
              letterSpacing: '0.02em',
            },
            BRAND_KIT.website
          ),
          el(
            'div',
            {
              display: 'flex',
              color: palette.mutedSlate,
              fontFamily: 'Inter',
              fontSize: 21,
              fontWeight: 500,
              letterSpacing: '0.04em',
            },
            BRAND_KIT.handle
          ),
        ]
      ),
    ]
  );
}

function buildEditorialLightTree(
  input: ComposePostImageInput,
  logoAzulUri: string
): SatoriNode {
  const { palette } = BRAND_KIT;
  const pillarInfo = BRAND_KIT.pillars[input.pillar];
  const label = (input.accentLabel ?? pillarInfo.label).toUpperCase();
  const headlineSize = input.headline.length > 52 ? 64 : input.headline.length > 36 ? 74 : 84;
  const { before, highlight, after } = splitByHighlight(
    input.headline,
    input.highlightPhrase
  );

  // Build inline-wrapped headline segments
  const headlineChildren: SatoriNode[] = [];
  if (highlight) {
    if (before.trim().length > 0) {
      headlineChildren.push(
        el(
          'span',
          {
            display: 'flex',
            color: palette.deepSpaceBlue,
          },
          before
        )
      );
    }
    headlineChildren.push(
      el(
        'span',
        {
          display: 'flex',
          backgroundColor: palette.softCyanHighlight,
          color: palette.propulsionBlue,
          padding: '2px 18px 6px 18px',
          borderRadius: 16,
        },
        highlight
      )
    );
    if (after.trim().length > 0) {
      headlineChildren.push(
        el(
          'span',
          {
            display: 'flex',
            color: palette.deepSpaceBlue,
          },
          after
        )
      );
    }
  }

  return el(
    'div',
    {
      display: 'flex',
      flexDirection: 'column',
      justifyContent: 'space-between',
      width: CANVAS_WIDTH,
      height: CANVAS_HEIGHT,
      backgroundColor: palette.stellarWhite,
      padding: '76px 76px 72px 76px',
      fontFamily: 'Space Grotesk',
    },
    [
      // Top header: Circle number + Pillar label
      el(
        'div',
        {
          display: 'flex',
          flexDirection: 'row',
          alignItems: 'center',
          gap: 20,
        },
        [
          el(
            'div',
            {
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: 72,
              height: 72,
              borderRadius: 999,
              backgroundColor: palette.propulsionBlue,
              color: palette.pureWhite,
              fontFamily: 'Space Grotesk',
              fontSize: 30,
              fontWeight: 700,
            },
            pillarInfo.code
          ),
          el(
            'div',
            {
              display: 'flex',
              flexDirection: 'column',
              gap: 4,
            },
            [
              el(
                'div',
                {
                  display: 'flex',
                  color: palette.propulsionBlue,
                  fontFamily: 'Inter',
                  fontSize: 22,
                  fontWeight: 700,
                  letterSpacing: '0.12em',
                },
                label
              ),
              el(
                'div',
                {
                  display: 'flex',
                  color: palette.darkSlate,
                  fontFamily: 'Inter',
                  fontSize: 19,
                  fontWeight: 500,
                },
                BRAND_KIT.tagline
              ),
            ]
          ),
        ]
      ),

      // Main editorial headline & subheadline
      el(
        'div',
        {
          display: 'flex',
          flexDirection: 'column',
          gap: 36,
          maxWidth: 928,
        },
        [
          highlight
            ? el(
                'div',
                {
                  display: 'flex',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                  columnGap: 14,
                  rowGap: 12,
                  fontFamily: 'Space Grotesk',
                  fontSize: headlineSize,
                  fontWeight: 700,
                  lineHeight: 1.12,
                  letterSpacing: '-0.025em',
                },
                headlineChildren
              )
            : el(
                'div',
                {
                  display: 'flex',
                  color: palette.deepSpaceBlue,
                  fontFamily: 'Space Grotesk',
                  fontSize: headlineSize,
                  fontWeight: 700,
                  lineHeight: 1.1,
                  letterSpacing: '-0.025em',
                },
                input.headline
              ),
          el('div', {
            display: 'flex',
            width: 110,
            height: 6,
            borderRadius: 999,
            backgroundImage: `linear-gradient(90deg, ${palette.propulsionBlue}, ${palette.orbitCyan})`,
          }),
          ...(input.subheadline
            ? [
                el(
                  'div',
                  {
                    display: 'flex',
                    color: palette.darkSlate,
                    fontFamily: 'Inter',
                    fontSize: 33,
                    fontWeight: 400,
                    lineHeight: 1.45,
                    maxWidth: 840,
                  },
                  input.subheadline
                ),
              ]
            : []),
        ]
      ),

      // Bottom footer: Blue logo left, @fabsoft.tech right
      el(
        'div',
        {
          display: 'flex',
          flexDirection: 'row',
          justifyContent: 'space-between',
          alignItems: 'center',
          width: '100%',
          paddingTop: 32,
          borderTop: '2px solid #E2E8F0',
        },
        [
          imgEl(logoAzulUri, 190, 48, { objectFit: 'contain' }),
          el(
            'div',
            {
              display: 'flex',
              alignItems: 'center',
              gap: 14,
            },
            [
              el(
                'div',
                {
                  display: 'flex',
                  color: palette.deepSpaceBlue,
                  fontFamily: 'Inter',
                  fontSize: 24,
                  fontWeight: 600,
                },
                BRAND_KIT.handle
              ),
            ]
          ),
        ]
      ),
    ]
  );
}

function buildDevTipCardTree(
  input: ComposePostImageInput,
  logoNegroProfileUri: string,
  cardImageUri: string | null
): SatoriNode {
  const { palette } = BRAND_KIT;
  const label = (input.accentLabel ?? BRAND_KIT.pillars[input.pillar].label).toUpperCase();
  const headlineSize = input.headline.length > 48 ? 50 : 58;

  // Split headline into two tones: first 3 words or highlightPhrase in #0052FF, rest in #040B1A
  const { before, highlight, after } = splitByHighlight(
    input.headline,
    input.highlightPhrase
  );

  let twoToneChildren: SatoriNode[];
  if (highlight) {
    twoToneChildren = [
      ...(before.trim().length > 0
        ? [el('span', { display: 'flex', color: palette.deepSpaceBlue }, before)]
        : []),
      el('span', { display: 'flex', color: palette.propulsionBlue }, highlight),
      ...(after.trim().length > 0
        ? [el('span', { display: 'flex', color: palette.deepSpaceBlue }, after)]
        : []),
    ];
  } else {
    const words = input.headline.split(' ');
    const splitPoint = Math.max(1, Math.min(3, Math.floor(words.length / 2)));
    const firstPart = words.slice(0, splitPoint).join(' ');
    const secondPart = words.slice(splitPoint).join(' ');
    twoToneChildren = [
      el('span', { display: 'flex', color: palette.propulsionBlue }, firstPart),
      ...(secondPart.length > 0
        ? [el('span', { display: 'flex', color: palette.deepSpaceBlue }, secondPart)]
        : []),
    ];
  }

  const centralVisualCard = cardImageUri
    ? el(
        'div',
        {
          display: 'flex',
          width: 944,
          height: 540,
          borderRadius: 28,
          overflow: 'hidden',
          border: '2px solid #E2E8F0',
          backgroundColor: palette.deepSpaceBlue,
        },
        imgEl(cardImageUri, 944, 540, { objectFit: 'cover' })
      )
    : el(
        'div',
        {
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          width: 944,
          height: 540,
          borderRadius: 28,
          padding: '38px 44px',
          backgroundColor: palette.deepSpaceBlue,
          backgroundImage:
            'radial-gradient(circle at 85% 20%, rgba(0,82,255,0.42) 0%, rgba(18,130,255,0.12) 40%, rgba(4,11,26,0) 72%)',
          border: '2px solid #1E293B',
        },
        [
          // Window controls bar
          el(
            'div',
            {
              display: 'flex',
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              width: '100%',
            },
            [
              el(
                'div',
                { display: 'flex', flexDirection: 'row', gap: 12 },
                [
                  el('div', {
                    display: 'flex',
                    width: 16,
                    height: 16,
                    borderRadius: 999,
                    backgroundColor: '#334155',
                  }),
                  el('div', {
                    display: 'flex',
                    width: 16,
                    height: 16,
                    borderRadius: 999,
                    backgroundColor: palette.propulsionBlue,
                  }),
                  el('div', {
                    display: 'flex',
                    width: 16,
                    height: 16,
                    borderRadius: 999,
                    backgroundColor: palette.orbitCyan,
                  }),
                ]
              ),
              el(
                'div',
                {
                  display: 'flex',
                  color: '#94A3B8',
                  fontFamily: 'Inter',
                  fontSize: 20,
                  fontWeight: 500,
                },
                'fabsoft-architecture.ts'
              ),
            ]
          ),
          // Clean abstract tech visual block
          el(
            'div',
            {
              display: 'flex',
              flexDirection: 'column',
              gap: 20,
            },
            [
              el(
                'div',
                {
                  display: 'flex',
                  color: '#60A5FA',
                  fontFamily: 'Inter',
                  fontSize: 24,
                  fontWeight: 600,
                },
                '// Consola de Lanzamiento · FabSoft'
              ),
              el(
                'div',
                {
                  display: 'flex',
                  color: palette.stellarWhite,
                  fontFamily: 'Space Grotesk',
                  fontSize: 42,
                  fontWeight: 700,
                  lineHeight: 1.2,
                },
                'Código limpio, arquitectura escalable y entregas cada viernes.'
              ),
            ]
          ),
          // Status pill row
          el(
            'div',
            {
              display: 'flex',
              flexDirection: 'row',
              gap: 16,
            },
            [
              el(
                'div',
                {
                  display: 'flex',
                  padding: '10px 20px',
                  borderRadius: 12,
                  backgroundColor: 'rgba(0,82,255,0.24)',
                  border: '1px solid rgba(18,130,255,0.5)',
                  color: '#B8ECFF',
                  fontFamily: 'Inter',
                  fontSize: 20,
                  fontWeight: 600,
                },
                'TypeScript Strict'
              ),
              el(
                'div',
                {
                  display: 'flex',
                  padding: '10px 20px',
                  borderRadius: 12,
                  backgroundColor: 'rgba(245,247,250,0.08)',
                  border: '1px solid rgba(245,247,250,0.16)',
                  color: palette.stellarWhite,
                  fontFamily: 'Inter',
                  fontSize: 20,
                  fontWeight: 500,
                },
                'IA + Cloud'
              ),
            ]
          ),
        ]
      );

  return el(
    'div',
    {
      display: 'flex',
      flexDirection: 'column',
      justifyContent: 'space-between',
      width: CANVAS_WIDTH,
      height: CANVAS_HEIGHT,
      backgroundColor: palette.pureWhite,
      padding: '68px 68px 64px 68px',
      fontFamily: 'Inter',
    },
    [
      // Profile header
      el(
        'div',
        {
          display: 'flex',
          flexDirection: 'row',
          justifyContent: 'space-between',
          alignItems: 'center',
          width: '100%',
        },
        [
          el(
            'div',
            {
              display: 'flex',
              flexDirection: 'row',
              alignItems: 'center',
              gap: 20,
            },
            [
              el(
                'div',
                {
                  display: 'flex',
                  width: 78,
                  height: 78,
                  borderRadius: 999,
                  overflow: 'hidden',
                  border: '2px solid #E2E8F0',
                },
                imgEl(logoNegroProfileUri, 78, 78, { objectFit: 'cover' })
              ),
              el(
                'div',
                {
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 4,
                },
                [
                  el(
                    'div',
                    {
                      display: 'flex',
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 10,
                    },
                    [
                      el(
                        'div',
                        {
                          display: 'flex',
                          color: palette.deepSpaceBlue,
                          fontFamily: 'Space Grotesk',
                          fontSize: 28,
                          fontWeight: 700,
                        },
                        BRAND_KIT.handle
                      ),
                      el('div', {
                        display: 'flex',
                        width: 14,
                        height: 14,
                        borderRadius: 999,
                        backgroundColor: palette.propulsionBlue,
                      }),
                    ]
                  ),
                  el(
                    'div',
                    {
                      display: 'flex',
                      color: palette.darkSlate,
                      fontFamily: 'Inter',
                      fontSize: 21,
                      fontWeight: 500,
                    },
                    BRAND_KIT.tagline
                  ),
                ]
              ),
            ]
          ),
          el(
            'div',
            {
              display: 'flex',
              flexDirection: 'row',
              alignItems: 'center',
              gap: 10,
            },
            [
              el('div', {
                display: 'flex',
                width: 8,
                height: 8,
                borderRadius: 999,
                backgroundColor: palette.propulsionBlue,
              }),
              el(
                'div',
                {
                  display: 'flex',
                  color: palette.darkSlate,
                  fontFamily: 'Inter',
                  fontSize: 18,
                  fontWeight: 600,
                  letterSpacing: '0.14em',
                },
                `${BRAND_KIT.pillars[input.pillar].code} / ${label}`
              ),
            ]
          ),
        ]
      ),

      // Two-tone headline + subheadline
      el(
        'div',
        {
          display: 'flex',
          flexDirection: 'column',
          gap: 20,
        },
        [
          el(
            'div',
            {
              display: 'flex',
              flexWrap: 'wrap',
              columnGap: 12,
              rowGap: 6,
              fontFamily: 'Space Grotesk',
              fontSize: headlineSize,
              fontWeight: 700,
              lineHeight: 1.12,
              letterSpacing: '-0.025em',
            },
            twoToneChildren
          ),
          ...(input.subheadline
            ? [
                el(
                  'div',
                  {
                    display: 'flex',
                    color: palette.darkSlate,
                    fontFamily: 'Inter',
                    fontSize: 28,
                    fontWeight: 400,
                    lineHeight: 1.4,
                  },
                  input.subheadline
                ),
              ]
            : []),
        ]
      ),

      // Central visual card
      centralVisualCard,

      // Footer
      el(
        'div',
        {
          display: 'flex',
          flexDirection: 'row',
          justifyContent: 'space-between',
          alignItems: 'center',
          width: '100%',
          paddingTop: 24,
          borderTop: '2px solid #F1F5F9',
        },
        [
          el(
            'div',
            {
              display: 'flex',
              color: palette.propulsionBlue,
              fontFamily: 'Space Grotesk',
              fontSize: 24,
              fontWeight: 700,
            },
            BRAND_KIT.website
          ),
          el(
            'div',
            {
              display: 'flex',
              color: '#64748B',
              fontFamily: 'Inter',
              fontSize: 19,
              fontWeight: 600,
              letterSpacing: '0.12em',
            },
            'SOFTWARE · IA · CLOUD · FUTURO'
          ),
        ]
      ),
    ]
  );
}

function checkIconSvg(color = '#0052FF', size = 20): SatoriNode {
  return {
    type: 'svg',
    props: {
      width: size,
      height: size,
      viewBox: '0 0 24 24',
      fill: 'none',
      children: {
        type: 'path',
        props: {
          d: 'M5 13l4 4L19 7',
          stroke: color,
          strokeWidth: 3,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
        },
      },
    },
  };
}

function buildPopCulture3dTree(
  input: ComposePostImageInput,
  logoNegroProfileUri: string,
  illustrationUri: string | null
): SatoriNode {
  const { palette } = BRAND_KIT;
  const headlineSize =
    input.headline.length > 52 ? 56 : input.headline.length > 36 ? 64 : 74;

  // Use explicit highlightPhrase or fall back to the last key word of headline
  let { before, highlight, after } = splitByHighlight(
    input.headline,
    input.highlightPhrase
  );

  if (!highlight) {
    const trimmed = input.headline.trim();
    const lastSpaceIdx = trimmed.lastIndexOf(' ');
    if (lastSpaceIdx > 0) {
      before = trimmed.slice(0, lastSpaceIdx);
      highlight = trimmed.slice(lastSpaceIdx + 1);
      after = '';
    } else {
      before = '';
      highlight = trimmed;
      after = '';
    }
  }

  const headlineChildren: SatoriNode[] = [];
  if (before.trim().length > 0) {
    headlineChildren.push(
      el('span', { display: 'flex', color: palette.deepSpaceBlue }, before.trim())
    );
  }
  if (highlight) {
    headlineChildren.push(
      el(
        'span',
        {
          display: 'flex',
          backgroundColor: palette.propulsionBlue,
          color: palette.pureWhite,
          padding: '4px 24px 8px 24px',
          borderRadius: 16,
        },
        highlight
      )
    );
  }
  if (after.trim().length > 0) {
    headlineChildren.push(
      el('span', { display: 'flex', color: palette.deepSpaceBlue }, after.trim())
    );
  }

  const visualBlock = illustrationUri
    ? el(
        'div',
        {
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
          width: 820,
          height: 640,
          backgroundColor: palette.pureWhite,
        },
        imgEl(illustrationUri, 820, 640, { objectFit: 'contain' })
      )
    : el(
        'div',
        {
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          width: 820,
          height: 600,
          borderRadius: 40,
          backgroundColor: '#F8FAFC',
          border: '2px solid #E2E8F0',
          padding: '44px 48px',
          gap: 32,
        },
        [
          // Stylized 3D-inspired dual-node showcase (local preview fallback)
          el(
            'div',
            {
              display: 'flex',
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 44,
              width: '100%',
            },
            [
              // Left stylized node: Human / Dev
              el(
                'div',
                {
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  width: 240,
                  height: 240,
                  borderRadius: 36,
                  backgroundColor: palette.pureWhite,
                  border: '3px solid #E2E8F0',
                  gap: 16,
                },
                [
                  el(
                    'div',
                    {
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      width: 96,
                      height: 96,
                      borderRadius: 999,
                      backgroundColor: '#EFF6FF',
                      border: `3px solid ${palette.propulsionBlue}`,
                      color: palette.propulsionBlue,
                      fontFamily: 'Space Grotesk',
                      fontSize: 34,
                      fontWeight: 700,
                    },
                    'DEV'
                  ),
                  el(
                    'div',
                    {
                      display: 'flex',
                      color: palette.deepSpaceBlue,
                      fontFamily: 'Space Grotesk',
                      fontSize: 22,
                      fontWeight: 700,
                    },
                    'Ingeniería Real'
                  ),
                ]
              ),
              // Connector badge
              el(
                'div',
                {
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  width: 72,
                  height: 72,
                  borderRadius: 999,
                  backgroundColor: palette.propulsionBlue,
                  color: palette.pureWhite,
                  fontFamily: 'Space Grotesk',
                  fontSize: 32,
                  fontWeight: 700,
                },
                '+'
              ),
              // Right stylized node: AI Core
              el(
                'div',
                {
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  width: 240,
                  height: 240,
                  borderRadius: 36,
                  backgroundColor: palette.deepSpaceBlue,
                  border: `3px solid ${palette.propulsionBlue}`,
                  gap: 16,
                },
                [
                  el(
                    'div',
                    {
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      width: 96,
                      height: 96,
                      borderRadius: 999,
                      backgroundColor: palette.propulsionBlue,
                      color: palette.pureWhite,
                      fontFamily: 'Space Grotesk',
                      fontSize: 36,
                      fontWeight: 700,
                    },
                    'IA'
                  ),
                  el(
                    'div',
                    {
                      display: 'flex',
                      color: palette.stellarWhite,
                      fontFamily: 'Space Grotesk',
                      fontSize: 22,
                      fontWeight: 700,
                    },
                    'Agentes 24/7'
                  ),
                ]
              ),
            ]
          ),
          // Sleek floating platform base
          el(
            'div',
            {
              display: 'flex',
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              width: 640,
              padding: '22px 32px',
              borderRadius: 24,
              backgroundColor: palette.pureWhite,
              border: '2px solid #CBD5E1',
            },
            [
              el(
                'div',
                {
                  display: 'flex',
                  color: palette.deepSpaceBlue,
                  fontFamily: 'Space Grotesk',
                  fontSize: 22,
                  fontWeight: 700,
                },
                'Escena 3D generada por IA en producción'
              ),
              el(
                'div',
                {
                  display: 'flex',
                  padding: '8px 18px',
                  borderRadius: 999,
                  backgroundColor: '#EFF6FF',
                  color: palette.propulsionBlue,
                  fontFamily: 'Inter',
                  fontSize: 18,
                  fontWeight: 700,
                },
                '1:1 3D CLAY'
              ),
            ]
          ),
        ]
      );

  return el(
    'div',
    {
      display: 'flex',
      flexDirection: 'column',
      justifyContent: 'space-between',
      alignItems: 'center',
      width: CANVAS_WIDTH,
      height: CANVAS_HEIGHT,
      backgroundColor: palette.pureWhite,
      padding: '60px 68px 48px 68px',
      fontFamily: 'Space Grotesk',
    },
    [
      // Top-left profile header
      el(
        'div',
        {
          display: 'flex',
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'flex-start',
          width: '100%',
          gap: 20,
        },
        [
          el(
            'div',
            {
              display: 'flex',
              width: 78,
              height: 78,
              borderRadius: 999,
              overflow: 'hidden',
              border: '2px solid #E2E8F0',
            },
            imgEl(logoNegroProfileUri, 78, 78, { objectFit: 'cover' })
          ),
          el(
            'div',
            {
              display: 'flex',
              flexDirection: 'column',
              gap: 4,
            },
            [
              el(
                'div',
                {
                  display: 'flex',
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 10,
                },
                [
                  el(
                    'div',
                    {
                      display: 'flex',
                      color: palette.deepSpaceBlue,
                      fontFamily: 'Space Grotesk',
                      fontSize: 28,
                      fontWeight: 700,
                    },
                    BRAND_KIT.handle
                  ),
                  el(
                    'div',
                    {
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      width: 24,
                      height: 24,
                      borderRadius: 999,
                      backgroundColor: palette.propulsionBlue,
                    },
                    checkIconSvg('#FFFFFF', 14)
                  ),
                ]
              ),
              el(
                'div',
                {
                  display: 'flex',
                  color: palette.darkSlate,
                  fontFamily: 'Inter',
                  fontSize: 20,
                  fontWeight: 500,
                },
                BRAND_KIT.tagline
              ),
            ]
          ),
        ]
      ),

      // Centered ultra-bold headline with solid cobalt badge
      el(
        'div',
        {
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'center',
          alignItems: 'center',
          textAlign: 'center',
          columnGap: 16,
          rowGap: 14,
          maxWidth: 920,
          fontFamily: 'Space Grotesk',
          fontSize: headlineSize,
          fontWeight: 700,
          lineHeight: 1.12,
          letterSpacing: '-0.025em',
        },
        headlineChildren
      ),

      // Bottom-half centered 3D illustration
      el(
        'div',
        {
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
          width: '100%',
        },
        visualBlock
      ),

      // Minimalist subtle footer
      el(
        'div',
        {
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
          width: '100%',
        },
        el(
          'div',
          {
            display: 'flex',
            color: palette.mutedSlate,
            fontFamily: 'Inter',
            fontSize: 20,
            fontWeight: 600,
            letterSpacing: '0.06em',
          },
          BRAND_KIT.website
        )
      ),
    ]
  );
}

const DEFAULT_WORKFLOW_STEPS: WorkflowStep[] = [
  {
    number: '01',
    title: 'Mensaje entrante en WhatsApp',
    detail: 'El cliente escribe a cualquier hora y la IA responde en segundos.',
  },
  {
    number: '02',
    title: 'Calificación y memoria con IA',
    detail: 'Entiende intención, historial y resuelve dudas frecuentes sin intervención.',
  },
  {
    number: '03',
    title: 'Agenda y confirmación automática',
    detail: 'Reserva la cita en el calendario y notifica al equipo en tiempo real.',
  },
];

function buildWorkflowDiagramTree(
  input: ComposePostImageInput,
  logoAzulUri: string
): SatoriNode {
  const { palette } = BRAND_KIT;
  const pillarInfo = BRAND_KIT.pillars[input.pillar];
  const label = (input.accentLabel ?? 'FLUJO AUTOMATIZADO').toUpperCase();
  const steps =
    input.workflowSteps && input.workflowSteps.length > 0
      ? input.workflowSteps.slice(0, 4)
      : DEFAULT_WORKFLOW_STEPS;
  const isCompact = steps.length >= 4;
  const headlineSize =
    input.headline.length > 52 ? 48 : input.headline.length > 36 ? 54 : 60;

  const { before, highlight, after } = splitByHighlight(
    input.headline,
    input.highlightPhrase
  );

  const headlineNode = highlight
    ? el(
        'div',
        {
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'center',
          alignItems: 'center',
          textAlign: 'center',
          columnGap: 12,
          rowGap: 6,
          fontFamily: 'Space Grotesk',
          fontSize: headlineSize,
          fontWeight: 700,
          lineHeight: 1.12,
          letterSpacing: '-0.025em',
          maxWidth: 920,
        },
        [
          ...(before.trim().length > 0
            ? [el('span', { display: 'flex', color: palette.deepSpaceBlue }, before.trim())]
            : []),
          el('span', { display: 'flex', color: palette.propulsionBlue }, highlight),
          ...(after.trim().length > 0
            ? [el('span', { display: 'flex', color: palette.deepSpaceBlue }, after.trim())]
            : []),
        ]
      )
    : el(
        'div',
        {
          display: 'flex',
          justifyContent: 'center',
          textAlign: 'center',
          color: palette.deepSpaceBlue,
          fontFamily: 'Space Grotesk',
          fontSize: headlineSize,
          fontWeight: 700,
          lineHeight: 1.12,
          letterSpacing: '-0.025em',
          maxWidth: 920,
        },
        input.headline
      );

  const stepNodes: SatoriNode[] = [];
  steps.forEach((step, index) => {
    if (index > 0) {
      stepNodes.push(
        el('div', {
          display: 'flex',
          width: 4,
          height: isCompact ? 16 : 26,
          backgroundColor: palette.orbitCyan,
        })
      );
    }

    stepNodes.push(
      el(
        'div',
        {
          display: 'flex',
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          width: '100%',
          backgroundColor: palette.pureWhite,
          border: '2px solid #E2E8F0',
          borderRadius: 22,
          padding: isCompact ? '20px 28px' : '26px 30px',
          gap: 22,
        },
        [
          // Numbered cobalt circle
          el(
            'div',
            {
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: isCompact ? 54 : 60,
              height: isCompact ? 54 : 60,
              borderRadius: 999,
              backgroundColor: palette.propulsionBlue,
              color: palette.pureWhite,
              fontFamily: 'Space Grotesk',
              fontSize: isCompact ? 22 : 24,
              fontWeight: 700,
              flexShrink: 0,
            },
            step.number
          ),
          // Step title + short detail
          el(
            'div',
            {
              display: 'flex',
              flexDirection: 'column',
              flex: 1,
              gap: 6,
            },
            [
              el(
                'div',
                {
                  display: 'flex',
                  color: palette.deepSpaceBlue,
                  fontFamily: 'Space Grotesk',
                  fontSize: isCompact ? 25 : 27,
                  fontWeight: 700,
                  lineHeight: 1.2,
                },
                step.title
              ),
              el(
                'div',
                {
                  display: 'flex',
                  color: palette.darkSlate,
                  fontFamily: 'Inter',
                  fontSize: isCompact ? 19 : 21,
                  fontWeight: 400,
                  lineHeight: 1.35,
                },
                step.detail
              ),
            ]
          ),
          // Right blue check badge
          el(
            'div',
            {
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: 42,
              height: 42,
              borderRadius: 999,
              backgroundColor: '#EFF6FF',
              border: '2px solid #BFDBFE',
              flexShrink: 0,
            },
            checkIconSvg(palette.propulsionBlue, 20)
          ),
        ]
      )
    );
  });

  return el(
    'div',
    {
      display: 'flex',
      flexDirection: 'column',
      justifyContent: 'space-between',
      width: CANVAS_WIDTH,
      height: CANVAS_HEIGHT,
      backgroundColor: '#F8FAFC',
      padding: '62px 72px 56px 72px',
      fontFamily: 'Space Grotesk',
    },
    [
      // Editorial top header
      el(
        'div',
        {
          display: 'flex',
          flexDirection: 'row',
          justifyContent: 'space-between',
          alignItems: 'center',
          width: '100%',
          paddingBottom: 22,
          borderBottom: '2px solid #E2E8F0',
        },
        [
          imgEl(logoAzulUri, 190, 48, { objectFit: 'contain' }),
          el(
            'div',
            {
              display: 'flex',
              flexDirection: 'row',
              alignItems: 'center',
              gap: 10,
            },
            [
              el('div', {
                display: 'flex',
                width: 9,
                height: 9,
                borderRadius: 999,
                backgroundColor: palette.propulsionBlue,
              }),
              el(
                'div',
                {
                  display: 'flex',
                  color: palette.darkSlate,
                  fontFamily: 'Inter',
                  fontSize: 18,
                  fontWeight: 600,
                  letterSpacing: '0.14em',
                },
                `${pillarInfo.code} / ${label}`
              ),
            ]
          ),
        ]
      ),

      // Centered headline + short subheadline
      el(
        'div',
        {
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 16,
          width: '100%',
        },
        [
          headlineNode,
          ...(input.subheadline
            ? [
                el(
                  'div',
                  {
                    display: 'flex',
                    justifyContent: 'center',
                    textAlign: 'center',
                    color: palette.darkSlate,
                    fontFamily: 'Inter',
                    fontSize: 25,
                    fontWeight: 400,
                    lineHeight: 1.4,
                    maxWidth: 820,
                  },
                  input.subheadline
                ),
              ]
            : []),
        ]
      ),

      // Vertically connected step cards
      el(
        'div',
        {
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          width: '100%',
        },
        stepNodes
      ),

      // Clean footer
      el(
        'div',
        {
          display: 'flex',
          flexDirection: 'row',
          justifyContent: 'space-between',
          alignItems: 'center',
          width: '100%',
          paddingTop: 24,
          borderTop: '2px solid #E2E8F0',
        },
        [
          el(
            'div',
            {
              display: 'flex',
              color: palette.propulsionBlue,
              fontFamily: 'Space Grotesk',
              fontSize: 24,
              fontWeight: 700,
            },
            BRAND_KIT.website
          ),
          el(
            'div',
            {
              display: 'flex',
              color: palette.deepSpaceBlue,
              fontFamily: 'Inter',
              fontSize: 22,
              fontWeight: 600,
            },
            BRAND_KIT.handle
          ),
        ]
      ),
    ]
  );
}

async function renderSatoriToPng(tree: SatoriNode, fonts: Font[]): Promise<Buffer> {
  // Cast required because Satori's ReactNode type expects ReactElement
  const svg = await satori(tree as unknown as Parameters<typeof satori>[0], {
    width: CANVAS_WIDTH,
    height: CANVAS_HEIGHT,
    fonts,
  });

  const resvg = new Resvg(svg, {
    fitTo: {
      mode: 'width',
      value: CANVAS_WIDTH,
    },
  });

  return Buffer.from(resvg.render().asPng());
}

async function exportInstagramJpeg(
  compositeBuffer: Buffer,
  flattenBackground = '#040B1A'
): Promise<Buffer> {
  let jpegBuffer = await sharp(compositeBuffer)
    .resize(CANVAS_WIDTH, CANVAS_HEIGHT, { fit: 'cover' })
    .flatten({ background: flattenBackground })
    .toColorspace('srgb')
    .jpeg({ quality: 90, mozjpeg: true })
    .toBuffer();

  if (jpegBuffer.byteLength >= MAX_INSTAGRAM_BYTES) {
    jpegBuffer = await sharp(compositeBuffer)
      .resize(CANVAS_WIDTH, CANVAS_HEIGHT, { fit: 'cover' })
      .flatten({ background: flattenBackground })
      .toColorspace('srgb')
      .jpeg({ quality: 80, mozjpeg: true })
      .toBuffer();
  }

  return jpegBuffer;
}

/**
 * 2-Layer Compositor -> Strict Instagram-ready JPEG sRGB 1080x1350 (4:5), quality 90, < 8 MB.
 */
export async function composePostImage(
  input: ComposePostImageInput
): Promise<Buffer> {
  const [fonts, logos] = await Promise.all([loadFonts(), loadLogos()]);

  let compositeBuffer: Buffer;
  let flattenBackground = '#040B1A';

  if (input.template === 'dark_tech_hero') {
    const hasBg = Boolean(input.aiBackgroundBuffer);
    const tree = buildDarkTechHeroTree(input, logos.color, hasBg);
    const overlayPng = await renderSatoriToPng(tree, fonts);

    if (input.aiBackgroundBuffer) {
      const normalizedBg = await sharp(input.aiBackgroundBuffer)
        .resize(CANVAS_WIDTH, CANVAS_HEIGHT, { fit: 'cover', position: 'center' })
        .toColorspace('srgb')
        .png()
        .toBuffer();

      compositeBuffer = await sharp(normalizedBg)
        .composite([{ input: overlayPng, top: 0, left: 0 }])
        .png()
        .toBuffer();
    } else {
      compositeBuffer = overlayPng;
    }
  } else if (input.template === 'editorial_light') {
    flattenBackground = '#F5F7FA';
    const tree = buildEditorialLightTree(input, logos.azul);
    compositeBuffer = await renderSatoriToPng(tree, fonts);
  } else if (input.template === 'pop_culture_3d') {
    flattenBackground = '#FFFFFF';
    let illustrationUri: string | null = null;
    if (input.aiBackgroundBuffer) {
      const normalizedIllustration = await sharp(input.aiBackgroundBuffer)
        .resize(820, 640, {
          fit: 'contain',
          background: { r: 255, g: 255, b: 255, alpha: 1 },
        })
        .flatten({ background: '#FFFFFF' })
        .toColorspace('srgb')
        .jpeg({ quality: 92 })
        .toBuffer();
      illustrationUri = `data:image/jpeg;base64,${normalizedIllustration.toString('base64')}`;
    }

    const tree = buildPopCulture3dTree(input, logos.negroProfile, illustrationUri);
    compositeBuffer = await renderSatoriToPng(tree, fonts);
  } else if (input.template === 'workflow_diagram') {
    flattenBackground = '#F8FAFC';
    const tree = buildWorkflowDiagramTree(input, logos.azul);
    compositeBuffer = await renderSatoriToPng(tree, fonts);
  } else {
    // dev_tip_card
    flattenBackground = '#FFFFFF';
    let cardImageUri: string | null = null;
    if (input.aiBackgroundBuffer) {
      const resizedCard = await sharp(input.aiBackgroundBuffer)
        .resize(944, 540, { fit: 'cover', position: 'center' })
        .toColorspace('srgb')
        .jpeg({ quality: 90 })
        .toBuffer();
      cardImageUri = `data:image/jpeg;base64,${resizedCard.toString('base64')}`;
    }

    const tree = buildDevTipCardTree(input, logos.negroProfile, cardImageUri);
    compositeBuffer = await renderSatoriToPng(tree, fonts);
  }

  return exportInstagramJpeg(compositeBuffer, flattenBackground);
}

function buildCarouselCoverTree(
  input: CarouselOutput,
  logos: { color: string; azul: string }
): SatoriNode {
  const { palette } = BRAND_KIT;
  const isDark = input.toneMode === 'empresarial';
  const pillarInfo = BRAND_KIT.pillars[input.pillar];
  const headlineSize =
    input.coverHeadline.length > 56
      ? 62
      : input.coverHeadline.length > 38
        ? 72
        : 82;

  const { before, highlight, after } = splitByHighlight(
    input.coverHeadline,
    input.coverHighlight
  );

  const primaryTextColor = isDark ? palette.stellarWhite : palette.deepSpaceBlue;
  const secondaryTextColor = isDark ? '#CBD5E1' : palette.darkSlate;
  const borderColor = isDark ? 'rgba(245, 247, 250, 0.14)' : '#E2E8F0';
  const highlightBg = isDark ? palette.propulsionBlue : palette.softCyanHighlight;
  const highlightTextColor = isDark ? palette.pureWhite : palette.propulsionBlue;
  const swipeColor = isDark ? palette.softCyanHighlight : palette.propulsionBlue;

  const headlineChildren: SatoriNode[] = [];
  if (highlight) {
    if (before.trim().length > 0) {
      headlineChildren.push(
        el('span', { display: 'flex', color: primaryTextColor }, before)
      );
    }
    headlineChildren.push(
      el(
        'span',
        {
          display: 'flex',
          backgroundColor: highlightBg,
          color: highlightTextColor,
          padding: '2px 18px 6px 18px',
          borderRadius: 16,
        },
        highlight
      )
    );
    if (after.trim().length > 0) {
      headlineChildren.push(
        el('span', { display: 'flex', color: primaryTextColor }, after)
      );
    }
  }

  const rootBackground = isDark
    ? {
        backgroundColor: palette.deepSpaceBlue,
        backgroundImage:
          'radial-gradient(circle at 86% 18%, rgba(0,82,255,0.42) 0%, rgba(18,130,255,0.14) 34%, rgba(4,11,26,0) 64%), radial-gradient(circle at 14% 88%, rgba(18,130,255,0.16) 0%, rgba(4,11,26,0) 48%)',
      }
    : {
        backgroundColor: palette.stellarWhite,
      };

  return el(
    'div',
    {
      display: 'flex',
      flexDirection: 'column',
      justifyContent: 'space-between',
      width: CANVAS_WIDTH,
      height: CANVAS_HEIGHT,
      padding: '76px 76px 72px 76px',
      fontFamily: 'Space Grotesk',
      ...rootBackground,
    },
    [
      // Top bar: Official FabSoft logo + Pillar editorial tag
      el(
        'div',
        {
          display: 'flex',
          flexDirection: 'row',
          justifyContent: 'space-between',
          alignItems: 'center',
          width: '100%',
          paddingBottom: 24,
          borderBottom: `2px solid ${borderColor}`,
        },
        [
          imgEl(isDark ? logos.color : logos.azul, 200, 50, {
            objectFit: 'contain',
          }),
          el(
            'div',
            {
              display: 'flex',
              flexDirection: 'row',
              alignItems: 'center',
              gap: 12,
            },
            [
              el('div', {
                display: 'flex',
                width: 9,
                height: 9,
                borderRadius: 999,
                backgroundColor: isDark ? palette.orbitCyan : palette.propulsionBlue,
              }),
              el(
                'div',
                {
                  display: 'flex',
                  color: secondaryTextColor,
                  fontFamily: 'Inter',
                  fontSize: 19,
                  fontWeight: 600,
                  letterSpacing: '0.14em',
                },
                `${pillarInfo.code} / ${pillarInfo.label.toUpperCase()}`
              ),
            ]
          ),
        ]
      ),

      // Main cover headline + subtitle
      el(
        'div',
        {
          display: 'flex',
          flexDirection: 'column',
          gap: 34,
          maxWidth: 920,
        },
        [
          el('div', {
            display: 'flex',
            width: 96,
            height: 6,
            borderRadius: 999,
            backgroundImage: `linear-gradient(90deg, ${palette.propulsionBlue}, ${palette.orbitCyan})`,
          }),
          highlight
            ? el(
                'div',
                {
                  display: 'flex',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                  columnGap: 14,
                  rowGap: 12,
                  fontFamily: 'Space Grotesk',
                  fontSize: headlineSize,
                  fontWeight: 700,
                  lineHeight: 1.12,
                  letterSpacing: '-0.025em',
                },
                headlineChildren
              )
            : el(
                'div',
                {
                  display: 'flex',
                  color: primaryTextColor,
                  fontFamily: 'Space Grotesk',
                  fontSize: headlineSize,
                  fontWeight: 700,
                  lineHeight: 1.1,
                  letterSpacing: '-0.025em',
                },
                input.coverHeadline
              ),
          el(
            'div',
            {
              display: 'flex',
              color: secondaryTextColor,
              fontFamily: 'Inter',
              fontSize: 33,
              fontWeight: 400,
              lineHeight: 1.44,
              maxWidth: 820,
            },
            input.coverSubtitle
          ),
        ]
      ),

      // Footer: @fabsoft._ left + DESLIZA -> right
      el(
        'div',
        {
          display: 'flex',
          flexDirection: 'row',
          justifyContent: 'space-between',
          alignItems: 'center',
          width: '100%',
          paddingTop: 28,
          borderTop: `2px solid ${borderColor}`,
        },
        [
          el(
            'div',
            {
              display: 'flex',
              color: primaryTextColor,
              fontFamily: 'Inter',
              fontSize: 23,
              fontWeight: 600,
            },
            BRAND_KIT.handle
          ),
          el(
            'div',
            {
              display: 'flex',
              alignItems: 'center',
              padding: '12px 24px',
              borderRadius: 999,
              backgroundColor: isDark
                ? 'rgba(0, 82, 255, 0.28)'
                : palette.softCyanHighlight,
              color: swipeColor,
              fontFamily: 'Space Grotesk',
              fontSize: 22,
              fontWeight: 700,
              letterSpacing: '0.12em',
            },
            'DESLIZA →'
          ),
        ]
      ),
    ]
  );
}

function buildCarouselNumberedSlideTree(
  slide: CarouselSlide,
  logoAzulUri: string
): SatoriNode {
  const { palette } = BRAND_KIT;
  const displayNumber = String(Number(slide.number));
  const headingSize = slide.heading.length > 72 ? 48 : slide.heading.length > 48 ? 54 : 60;

  return el(
    'div',
    {
      display: 'flex',
      flexDirection: 'column',
      justifyContent: 'space-between',
      width: CANVAS_WIDTH,
      height: CANVAS_HEIGHT,
      backgroundColor: palette.stellarWhite,
      padding: '84px 80px 72px 80px',
      fontFamily: 'Space Grotesk',
    },
    [
      // Top centered numbered circle (30X editorial style)
      el(
        'div',
        {
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
          width: '100%',
        },
        el(
          'div',
          {
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: 92,
            height: 92,
            borderRadius: 999,
            backgroundColor: palette.pureWhite,
            border: `3px solid ${palette.deepSpaceBlue}`,
            color: palette.deepSpaceBlue,
            fontFamily: 'Space Grotesk',
            fontSize: 42,
            fontWeight: 700,
          },
          displayNumber
        )
      ),

      // Central editorial block: soft cyan highlight marker + bold heading + clean body
      el(
        'div',
        {
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          textAlign: 'center',
          gap: 32,
          width: '100%',
          padding: '0 16px',
        },
        [
          el(
            'div',
            {
              display: 'flex',
              justifyContent: 'center',
              backgroundColor: palette.softCyanHighlight,
              color: palette.propulsionBlue,
              padding: '12px 28px',
              borderRadius: 18,
              fontFamily: 'Space Grotesk',
              fontSize: 34,
              fontWeight: 700,
              lineHeight: 1.2,
              textAlign: 'center',
            },
            slide.highlight
          ),
          el(
            'div',
            {
              display: 'flex',
              justifyContent: 'center',
              color: palette.deepSpaceBlue,
              fontFamily: 'Space Grotesk',
              fontSize: headingSize,
              fontWeight: 700,
              lineHeight: 1.14,
              letterSpacing: '-0.025em',
              textAlign: 'center',
              maxWidth: 880,
            },
            slide.heading
          ),
          el(
            'div',
            {
              display: 'flex',
              justifyContent: 'center',
              color: palette.darkSlate,
              fontFamily: 'Inter',
              fontSize: 33,
              fontWeight: 400,
              lineHeight: 1.48,
              textAlign: 'center',
              maxWidth: 820,
            },
            slide.body
          ),
        ]
      ),

      // Footer: Blue FabSoft logo bottom-left, @fabsoft._ bottom-right
      el(
        'div',
        {
          display: 'flex',
          flexDirection: 'row',
          justifyContent: 'space-between',
          alignItems: 'center',
          width: '100%',
          paddingTop: 30,
          borderTop: '2px solid #E2E8F0',
        },
        [
          imgEl(logoAzulUri, 190, 48, { objectFit: 'contain' }),
          el(
            'div',
            {
              display: 'flex',
              color: palette.deepSpaceBlue,
              fontFamily: 'Inter',
              fontSize: 23,
              fontWeight: 600,
            },
            BRAND_KIT.handle
          ),
        ]
      ),
    ]
  );
}

function buildCarouselClosingTree(
  input: CarouselOutput,
  logoColorUri: string,
  totalSlides: number
): SatoriNode {
  const { palette } = BRAND_KIT;
  const headlineSize = input.closingHeadline.length > 56 ? 58 : 68;
  const slideCounter = `${String(totalSlides).padStart(2, '0')} / ${String(totalSlides).padStart(2, '0')}`;

  return el(
    'div',
    {
      display: 'flex',
      flexDirection: 'column',
      justifyContent: 'space-between',
      width: CANVAS_WIDTH,
      height: CANVAS_HEIGHT,
      backgroundColor: palette.deepSpaceBlue,
      backgroundImage:
        'radial-gradient(circle at 82% 20%, rgba(0,82,255,0.44) 0%, rgba(18,130,255,0.14) 34%, rgba(4,11,26,0) 64%), radial-gradient(circle at 18% 85%, rgba(18,130,255,0.18) 0%, rgba(4,11,26,0) 50%)',
      padding: '76px 76px 72px 76px',
      fontFamily: 'Space Grotesk',
    },
    [
      // Top bar: Official FabSoft logo + closing slide index
      el(
        'div',
        {
          display: 'flex',
          flexDirection: 'row',
          justifyContent: 'space-between',
          alignItems: 'center',
          width: '100%',
          paddingBottom: 24,
          borderBottom: '1px solid rgba(245, 247, 250, 0.14)',
        },
        [
          imgEl(logoColorUri, 205, 52, { objectFit: 'contain' }),
          el(
            'div',
            {
              display: 'flex',
              color: palette.mutedSlate,
              fontFamily: 'Inter',
              fontSize: 20,
              fontWeight: 600,
              letterSpacing: '0.16em',
            },
            slideCounter
          ),
        ]
      ),

      // Main closing message + Inverse CTA callout
      el(
        'div',
        {
          display: 'flex',
          flexDirection: 'column',
          gap: 32,
          maxWidth: 900,
        },
        [
          el('div', {
            display: 'flex',
            width: 84,
            height: 6,
            borderRadius: 999,
            backgroundImage: `linear-gradient(90deg, ${palette.propulsionBlue}, ${palette.orbitCyan})`,
          }),
          el(
            'div',
            {
              display: 'flex',
              color: palette.stellarWhite,
              fontFamily: 'Space Grotesk',
              fontSize: headlineSize,
              fontWeight: 700,
              lineHeight: 1.1,
              letterSpacing: '-0.025em',
            },
            input.closingHeadline
          ),
          el(
            'div',
            {
              display: 'flex',
              color: '#CBD5E1',
              fontFamily: 'Inter',
              fontSize: 32,
              fontWeight: 400,
              lineHeight: 1.46,
              maxWidth: 820,
            },
            input.closingBody
          ),
          el(
            'div',
            {
              display: 'flex',
              marginTop: 8,
              padding: '28px 34px',
              borderRadius: 22,
              backgroundColor: 'rgba(0, 82, 255, 0.24)',
              border: '2px solid rgba(18, 130, 255, 0.72)',
              color: palette.pureWhite,
              fontFamily: 'Space Grotesk',
              fontSize: 30,
              fontWeight: 600,
              lineHeight: 1.35,
            },
            input.closingCta
          ),
        ]
      ),

      // Footer: fabsoft.app + @fabsoft._
      el(
        'div',
        {
          display: 'flex',
          flexDirection: 'row',
          justifyContent: 'space-between',
          alignItems: 'center',
          width: '100%',
          paddingTop: 28,
          borderTop: '1px solid rgba(245, 247, 250, 0.14)',
        },
        [
          el(
            'div',
            {
              display: 'flex',
              color: palette.stellarWhite,
              fontFamily: 'Space Grotesk',
              fontSize: 24,
              fontWeight: 700,
            },
            BRAND_KIT.website
          ),
          el(
            'div',
            {
              display: 'flex',
              color: palette.mutedSlate,
              fontFamily: 'Inter',
              fontSize: 22,
              fontWeight: 500,
            },
            BRAND_KIT.handle
          ),
        ]
      ),
    ]
  );
}

/**
 * Renders a complete multi-slide Instagram carousel (Cover + numbered slides + Closing)
 * as strict 1080x1350 (4:5) sRGB JPEG buffers (< 8 MB each).
 */
export async function composeCarouselSlides(
  input: CarouselOutput
): Promise<Buffer[]> {
  const [fonts, logos] = await Promise.all([loadFonts(), loadLogos()]);
  const totalSlides = input.slides.length + 2;

  const trees: Array<{ tree: SatoriNode; flattenBg: string }> = [
    {
      tree: buildCarouselCoverTree(input, logos),
      flattenBg:
        input.toneMode === 'empresarial'
          ? BRAND_KIT.palette.deepSpaceBlue
          : BRAND_KIT.palette.stellarWhite,
    },
    ...input.slides.map((slide) => ({
      tree: buildCarouselNumberedSlideTree(slide, logos.azul),
      flattenBg: BRAND_KIT.palette.stellarWhite,
    })),
    {
      tree: buildCarouselClosingTree(input, logos.color, totalSlides),
      flattenBg: BRAND_KIT.palette.deepSpaceBlue,
    },
  ];

  return Promise.all(
    trees.map(async ({ tree, flattenBg }) => {
      const png = await renderSatoriToPng(tree, fonts);
      return exportInstagramJpeg(png, flattenBg);
    })
  );
}
