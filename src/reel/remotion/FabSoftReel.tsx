import React from 'react';
import {
  AbsoluteFill,
  Audio,
  Sequence,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';
import type { ReelScene } from '../../ai/schemas.js';
import type { WordTiming } from '../tts.js';
import {
  REEL_HOOK_SECONDS,
  REEL_OUTRO_SECONDS,
  type ReelCompositionProps,
} from './types.js';

const FONT_STACK =
  '"Space Grotesk", "Inter", "DejaVu Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';

interface SubtitleWindow {
  words: WordTiming[];
  activeIndex: number;
  activeWordStartMs: number;
}

interface ThemePalette {
  isDark: boolean;
  bg: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  cardBg: string;
  cardBorder: string;
  cardShadow: string;
  accent: string;
  accentLight: string;
  accentSoft: string;
  pillBg: string;
  pillBorder: string;
  subtitleBg: string;
  subtitleBorder: string;
  subtitleText: string;
}

function getPalette(isDark: boolean): ThemePalette {
  if (isDark) {
    return {
      isDark: true,
      bg: '#040B1A',
      textPrimary: '#FFFFFF',
      textSecondary: '#CBD5E1',
      textMuted: '#94A3B8',
      cardBg: 'rgba(10, 24, 52, 0.94)',
      cardBorder: 'rgba(18, 130, 255, 0.45)',
      cardShadow: '0 24px 64px rgba(0, 0, 0, 0.55), 0 0 42px rgba(0, 82, 255, 0.22)',
      accent: '#0052FF',
      accentLight: '#1282FF',
      accentSoft: 'rgba(0, 82, 255, 0.22)',
      pillBg: 'rgba(0, 82, 255, 0.2)',
      pillBorder: 'rgba(18, 130, 255, 0.5)',
      subtitleBg: 'rgba(4, 11, 26, 0.9)',
      subtitleBorder: 'rgba(18, 130, 255, 0.48)',
      subtitleText: '#CBD5E1',
    };
  }

  return {
    isDark: false,
    bg: '#FAF9F6',
    textPrimary: '#040B1A',
    textSecondary: '#334155',
    textMuted: '#64748B',
    cardBg: '#FFFFFF',
    cardBorder: 'rgba(4, 11, 26, 0.12)',
    cardShadow: '0 24px 54px rgba(4, 11, 26, 0.09)',
    accent: '#0052FF',
    accentLight: '#1282FF',
    accentSoft: 'rgba(0, 82, 255, 0.1)',
    pillBg: '#FFFFFF',
    pillBorder: 'rgba(4, 11, 26, 0.12)',
    subtitleBg: 'rgba(4, 11, 26, 0.92)',
    subtitleBorder: 'rgba(0, 82, 255, 0.45)',
    subtitleText: '#E2E8F0',
  };
}

function getKaraokeWindow(
  wordTimings: WordTiming[],
  currentMs: number,
  windowSize = 4
): SubtitleWindow | null {
  if (wordTimings.length === 0) return null;

  let activeGlobalIdx = -1;
  for (let i = 0; i < wordTimings.length; i++) {
    const item = wordTimings[i];
    if (!item) continue;
    if (currentMs >= item.startMs && currentMs <= item.endMs + 140) {
      activeGlobalIdx = i;
      break;
    }
    if (currentMs > item.endMs) {
      activeGlobalIdx = i;
    }
  }

  if (activeGlobalIdx === -1) {
    const first = wordTimings[0];
    if (first && currentMs + 400 >= first.startMs) {
      activeGlobalIdx = 0;
    } else {
      return null;
    }
  }

  const pageIndex = Math.floor(activeGlobalIdx / windowSize);
  const start = pageIndex * windowSize;
  const slice = wordTimings.slice(start, start + windowSize);
  const activeIndex = activeGlobalIdx - start;
  const activeWordStartMs = slice[activeIndex]?.startMs ?? currentMs;

  return { words: slice, activeIndex, activeWordStartMs };
}

function renderHighlightedTitle(
  title: string,
  highlightWord: string | null,
  isDark: boolean
): React.ReactNode {
  if (!highlightWord || !title.includes(highlightWord)) {
    return title;
  }

  const idx = title.indexOf(highlightWord);
  const before = title.slice(0, idx);
  const after = title.slice(idx + highlightWord.length);

  return (
    <>
      {before}
      <span
        style={{
          color: '#FFFFFF',
          backgroundColor: '#0052FF',
          padding: '4px 22px',
          borderRadius: 20,
          display: 'inline-block',
          boxShadow: isDark
            ? '0 0 36px rgba(0, 82, 255, 0.65)'
            : '0 10px 28px rgba(0, 82, 255, 0.3)',
        }}
      >
        {highlightWord}
      </span>
      {after}
    </>
  );
}

/**
 * Scene 0: Explosive Hook (first 2.8s)
 * Fast camera zoom (1.12 -> 1.0), giant spring headline, impact badge.
 */
const HookScene: React.FC<{
  topTitle: string;
  highlightWord: string | null;
  palette: ThemePalette;
  frame: number;
  fps: number;
  hookFrames: number;
}> = ({ topTitle, highlightWord, palette, frame, fps, hookFrames }) => {
  const zoomScale = interpolate(frame, [0, Math.min(22, hookFrames)], [1.12, 1.0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  const headlineSpring = spring({
    frame,
    fps,
    config: { damping: 13, stiffness: 150 },
  });

  const badgeSpring = spring({
    frame: Math.max(0, frame - 4),
    fps,
    config: { damping: 14, stiffness: 180 },
  });

  const exitOpacity = interpolate(
    frame,
    [Math.max(0, hookFrames - 8), hookFrames],
    [1, 0],
    { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }
  );

  return (
    <AbsoluteFill
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '120px 68px 280px 68px',
        opacity: exitOpacity,
        transform: `scale(${zoomScale})`,
      }}
    >
      {/* Impact badge */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 14,
          backgroundColor: palette.pillBg,
          border: `2px solid ${palette.pillBorder}`,
          padding: '14px 30px',
          borderRadius: 999,
          marginBottom: 44,
          opacity: interpolate(badgeSpring, [0, 1], [0, 1]),
          transform: `translateY(${interpolate(badgeSpring, [0, 1], [-24, 0])}px) scale(${interpolate(badgeSpring, [0, 1], [0.86, 1])})`,
          boxShadow: palette.isDark
            ? '0 0 32px rgba(0, 82, 255, 0.35)'
            : '0 8px 24px rgba(4, 11, 26, 0.08)',
        }}
      >
        <div
          style={{
            width: 14,
            height: 14,
            borderRadius: '50%',
            backgroundColor: '#1282FF',
            boxShadow: '0 0 16px #1282FF',
          }}
        />
        <span
          style={{
            fontSize: 26,
            fontWeight: 800,
            letterSpacing: '0.1em',
            textTransform: 'uppercase',
            color: palette.isDark ? '#B8ECFF' : '#0052FF',
          }}
        >
          ⚡ MIRA ESTO · @fabsoft._
        </span>
      </div>

      {/* Giant hook headline */}
      <div
        style={{
          fontSize: 78,
          fontWeight: 800,
          lineHeight: 1.1,
          letterSpacing: '-0.03em',
          textAlign: 'center',
          color: palette.textPrimary,
          opacity: interpolate(headlineSpring, [0, 1], [0, 1]),
          transform: `translateY(${interpolate(headlineSpring, [0, 1], [40, 0])}px) scale(${interpolate(headlineSpring, [0, 1], [0.92, 1])})`,
        }}
      >
        {renderHighlightedTitle(topTitle, highlightWord, palette.isDark)}
      </div>

      {/* Animated accent bar */}
      <div
        style={{
          marginTop: 48,
          width: interpolate(headlineSpring, [0, 1], [40, 220]),
          height: 10,
          borderRadius: 999,
          background: 'linear-gradient(90deg, #0052FF 0%, #1282FF 100%)',
          boxShadow: '0 0 28px rgba(0, 82, 255, 0.6)',
        }}
      />
    </AbsoluteFill>
  );
};

/**
 * Visual Type 1: Realistic WhatsApp chat_mockup
 */
const ChatMockupScene: React.FC<{
  scene: ReelScene;
  palette: ThemePalette;
  localFrame: number;
  sceneDuration: number;
  fps: number;
}> = ({ scene, palette, localFrame, sceneDuration, fps }) => {
  const cardIn = spring({
    frame: localFrame,
    fps,
    config: { damping: 15, stiffness: 140 },
  });
  const incomingPop = spring({
    frame: Math.max(0, localFrame - 4),
    fps,
    config: { damping: 13, stiffness: 170 },
  });
  const replyPop = spring({
    frame: Math.max(0, localFrame - 18),
    fps,
    config: { damping: 13, stiffness: 165 },
  });

  const camScale = interpolate(localFrame, [0, sceneDuration], [0.98, 1.03], {
    extrapolateRight: 'clamp',
  });
  const camY = interpolate(localFrame, [0, sceneDuration], [10, -8], {
    extrapolateRight: 'clamp',
  });

  const clientText = scene.chatMessage ?? scene.subtitle;

  return (
    <div
      style={{
        width: '100%',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: 32,
        transform: `scale(${camScale}) translateY(${camY}px)`,
      }}
    >
      {/* Badge pill */}
      <div
        style={{
          fontSize: 22,
          fontWeight: 800,
          letterSpacing: '0.12em',
          textTransform: 'uppercase',
          color: palette.isDark ? '#B8ECFF' : '#0052FF',
          backgroundColor: palette.accentSoft,
          border: `1.5px solid ${palette.pillBorder}`,
          padding: '10px 26px',
          borderRadius: 999,
        }}
      >
        {scene.step} · {scene.badge}
      </div>

      {/* WhatsApp Window Card */}
      <div
        style={{
          width: '100%',
          borderRadius: 36,
          overflow: 'hidden',
          backgroundColor: palette.isDark ? '#0B141A' : '#EFEAE2',
          border: `2px solid ${palette.isDark ? 'rgba(37, 211, 102, 0.35)' : 'rgba(4, 11, 26, 0.14)'}`,
          boxShadow: palette.cardShadow,
          opacity: interpolate(cardIn, [0, 1], [0, 1]),
          transform: `translateY(${interpolate(cardIn, [0, 1], [34, 0])}px)`,
        }}
      >
        {/* Top WhatsApp Bar */}
        <div
          style={{
            backgroundColor: palette.isDark ? '#1F2C34' : '#075E54',
            padding: '24px 30px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 18 }}>
            <div
              style={{
                width: 62,
                height: 62,
                borderRadius: '50%',
                background: 'linear-gradient(135deg, #0052FF 0%, #25D366 100%)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: 28,
                fontWeight: 800,
                color: '#FFFFFF',
                position: 'relative',
              }}
            >
              CL
              <div
                style={{
                  position: 'absolute',
                  bottom: 2,
                  right: 2,
                  width: 16,
                  height: 16,
                  borderRadius: '50%',
                  backgroundColor: '#25D366',
                  border: '3px solid #1F2C34',
                }}
              />
            </div>
            <div>
              <div style={{ fontSize: 30, fontWeight: 800, color: '#FFFFFF' }}>
                Cliente · en línea
              </div>
              <div style={{ fontSize: 22, fontWeight: 500, color: '#8696A0' }}>
                WhatsApp Business · 23:47
              </div>
            </div>
          </div>

          {scene.metric ? (
            <div
              style={{
                fontSize: 22,
                fontWeight: 800,
                color: '#FFFFFF',
                backgroundColor: '#25D366',
                padding: '8px 18px',
                borderRadius: 999,
              }}
            >
              {scene.metric}
            </div>
          ) : null}
        </div>

        {/* Chat messages container */}
        <div
          style={{
            padding: '38px 30px 42px 30px',
            display: 'flex',
            flexDirection: 'column',
            gap: 28,
          }}
        >
          {/* Incoming Client Bubble */}
          <div
            style={{
              alignSelf: 'flex-start',
              maxWidth: '84%',
              backgroundColor: palette.isDark ? '#202C33' : '#FFFFFF',
              color: palette.isDark ? '#F1F5F9' : '#111B21',
              padding: '22px 26px',
              borderRadius: '26px 26px 26px 8px',
              boxShadow: '0 8px 24px rgba(0, 0, 0, 0.16)',
              opacity: interpolate(incomingPop, [0, 1], [0, 1]),
              transform: `translateX(${interpolate(incomingPop, [0, 1], [-30, 0])}px) scale(${interpolate(incomingPop, [0, 1], [0.9, 1])})`,
            }}
          >
            <div style={{ fontSize: 31, fontWeight: 600, lineHeight: 1.3 }}>
              {clientText}
            </div>
            <div
              style={{
                fontSize: 20,
                color: '#8696A0',
                textAlign: 'right',
                marginTop: 10,
              }}
            >
              23:47
            </div>
          </div>

          {/* Outgoing AI Agent Bubble */}
          <div
            style={{
              alignSelf: 'flex-end',
              maxWidth: '86%',
              backgroundColor: palette.isDark ? '#005C4B' : '#D9FDD3',
              color: palette.isDark ? '#FFFFFF' : '#111B21',
              padding: '24px 28px',
              borderRadius: '26px 26px 8px 26px',
              boxShadow: '0 10px 28px rgba(0, 0, 0, 0.2)',
              opacity: interpolate(replyPop, [0, 1], [0, 1]),
              transform: `translateX(${interpolate(replyPop, [0, 1], [30, 0])}px) scale(${interpolate(replyPop, [0, 1], [0.88, 1])})`,
            }}
          >
            <div
              style={{
                fontSize: 20,
                fontWeight: 800,
                color: palette.isDark ? '#7DD3FC' : '#0052FF',
                letterSpacing: '0.06em',
                textTransform: 'uppercase',
                marginBottom: 8,
              }}
            >
              🤖 Agente IA FabSoft
            </div>
            <div style={{ fontSize: 32, fontWeight: 700, lineHeight: 1.25 }}>
              {scene.title}
            </div>
            <div
              style={{
                fontSize: 26,
                fontWeight: 500,
                opacity: 0.9,
                lineHeight: 1.3,
                marginTop: 8,
              }}
            >
              {scene.subtitle}
            </div>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'flex-end',
                gap: 8,
                marginTop: 12,
                fontSize: 20,
                color: palette.isDark ? '#CBD5E1' : '#667781',
              }}
            >
              <span>23:47</span>
              <span style={{ color: '#53BDEB', fontWeight: 800, fontSize: 24 }}>
                ✓✓
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

/**
 * Visual Type 2: Giant Hero Metric (big_metric)
 */
const BigMetricScene: React.FC<{
  scene: ReelScene;
  palette: ThemePalette;
  localFrame: number;
  sceneDuration: number;
  fps: number;
}> = ({ scene, palette, localFrame, sceneDuration, fps }) => {
  const metricSpring = spring({
    frame: localFrame,
    fps,
    config: { damping: 11, stiffness: 155 },
  });
  const textSpring = spring({
    frame: Math.max(0, localFrame - 8),
    fps,
    config: { damping: 14, stiffness: 140 },
  });

  const camScale = interpolate(localFrame, [0, sceneDuration], [0.97, 1.04], {
    extrapolateRight: 'clamp',
  });

  const displayMetric = scene.metric ?? scene.step;

  return (
    <div
      style={{
        width: '100%',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        textAlign: 'center',
        gap: 30,
        transform: `scale(${camScale})`,
      }}
    >
      {/* Badge */}
      <div
        style={{
          fontSize: 24,
          fontWeight: 800,
          letterSpacing: '0.14em',
          textTransform: 'uppercase',
          color: palette.isDark ? '#B8ECFF' : '#0052FF',
          backgroundColor: palette.accentSoft,
          border: `1.5px solid ${palette.pillBorder}`,
          padding: '12px 30px',
          borderRadius: 999,
        }}
      >
        {scene.step} · {scene.badge}
      </div>

      {/* Giant 136px Metric */}
      <div
        style={{
          position: 'relative',
          padding: '34px 62px',
          borderRadius: 42,
          backgroundColor: palette.isDark
            ? 'rgba(0, 82, 255, 0.18)'
            : 'rgba(0, 82, 255, 0.08)',
          border: '3px solid #0052FF',
          boxShadow: palette.isDark
            ? '0 0 80px rgba(0, 82, 255, 0.5), inset 0 0 36px rgba(18, 130, 255, 0.25)'
            : '0 22px 54px rgba(0, 82, 255, 0.2)',
          opacity: interpolate(metricSpring, [0, 1], [0, 1]),
          transform: `scale(${interpolate(metricSpring, [0, 1], [0.65, 1])})`,
        }}
      >
        <div
          style={{
            fontSize: 136,
            fontWeight: 900,
            lineHeight: 1.0,
            letterSpacing: '-0.04em',
            color: palette.isDark ? '#FFFFFF' : '#0052FF',
          }}
        >
          {displayMetric}
        </div>
      </div>

      {/* Explanation Card */}
      <div
        style={{
          width: '100%',
          backgroundColor: palette.cardBg,
          border: `2px solid ${palette.cardBorder}`,
          borderRadius: 32,
          padding: '36px 38px',
          boxShadow: palette.cardShadow,
          opacity: interpolate(textSpring, [0, 1], [0, 1]),
          transform: `translateY(${interpolate(textSpring, [0, 1], [32, 0])}px)`,
        }}
      >
        <div
          style={{
            fontSize: 44,
            fontWeight: 800,
            color: palette.textPrimary,
            lineHeight: 1.16,
            marginBottom: 14,
          }}
        >
          {scene.title}
        </div>
        <div
          style={{
            fontSize: 30,
            fontWeight: 500,
            color: palette.textSecondary,
            lineHeight: 1.32,
          }}
        >
          {scene.subtitle}
        </div>
      </div>
    </div>
  );
};

/**
 * Visual Type 3: Floating iOS/macOS Notification Banner + Result Card (alert_popup)
 */
const AlertPopupScene: React.FC<{
  scene: ReelScene;
  palette: ThemePalette;
  localFrame: number;
  sceneDuration: number;
  fps: number;
}> = ({ scene, palette, localFrame, sceneDuration, fps }) => {
  const bannerDrop = spring({
    frame: Math.max(0, localFrame - 3),
    fps,
    config: { damping: 12, stiffness: 170 },
  });
  const cardSpring = spring({
    frame: Math.max(0, localFrame - 10),
    fps,
    config: { damping: 15, stiffness: 145 },
  });

  const camY = interpolate(localFrame, [0, sceneDuration], [8, -10], {
    extrapolateRight: 'clamp',
  });

  const alertText = scene.chatMessage ?? scene.title;

  return (
    <div
      style={{
        width: '100%',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: 38,
        transform: `translateY(${camY}px)`,
      }}
    >
      {/* Floating iOS / macOS Notification Banner */}
      <div
        style={{
          width: '100%',
          backgroundColor: palette.isDark
            ? 'rgba(22, 34, 58, 0.96)'
            : 'rgba(255, 255, 255, 0.98)',
          border: `2px solid ${palette.isDark ? 'rgba(184, 236, 255, 0.35)' : 'rgba(0, 82, 255, 0.22)'}`,
          borderRadius: 34,
          padding: '28px 32px',
          boxShadow: palette.isDark
            ? '0 24px 64px rgba(0, 0, 0, 0.6), 0 0 34px rgba(0, 82, 255, 0.32)'
            : '0 24px 56px rgba(4, 11, 26, 0.14)',
          display: 'flex',
          alignItems: 'center',
          gap: 24,
          opacity: interpolate(bannerDrop, [0, 1], [0, 1]),
          transform: `translateY(${interpolate(bannerDrop, [0, 1], [-120, 0])}px) scale(${interpolate(bannerDrop, [0, 1], [0.92, 1])})`,
        }}
      >
        {/* App Bell / Blue Dot Icon */}
        <div
          style={{
            width: 78,
            height: 78,
            borderRadius: 22,
            background: 'linear-gradient(135deg, #0052FF 0%, #1282FF 100%)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: 38,
            color: '#FFFFFF',
            flexShrink: 0,
            boxShadow: '0 10px 28px rgba(0, 82, 255, 0.45)',
            position: 'relative',
          }}
        >
          🔔
          <div
            style={{
              position: 'absolute',
              top: -6,
              right: -6,
              width: 22,
              height: 22,
              borderRadius: '50%',
              backgroundColor: '#38BDF8',
              border: '3px solid #040B1A',
            }}
          />
        </div>

        <div style={{ flex: 1, minWidth: 0 }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              marginBottom: 6,
            }}
          >
            <span
              style={{
                fontSize: 22,
                fontWeight: 800,
                color: palette.isDark ? '#7DD3FC' : '#0052FF',
                letterSpacing: '0.06em',
                textTransform: 'uppercase',
              }}
            >
              FabSoft AI
            </span>
            <span
              style={{
                fontSize: 21,
                fontWeight: 600,
                color: palette.textMuted,
              }}
            >
              ahora
            </span>
          </div>
          <div
            style={{
              fontSize: 31,
              fontWeight: 700,
              color: palette.textPrimary,
              lineHeight: 1.25,
            }}
          >
            {alertText}
          </div>
        </div>
      </div>

      {/* Result Detail Card */}
      <div
        style={{
          width: '100%',
          backgroundColor: palette.cardBg,
          border: `2px solid ${palette.cardBorder}`,
          borderRadius: 34,
          padding: '40px 38px',
          boxShadow: palette.cardShadow,
          opacity: interpolate(cardSpring, [0, 1], [0, 1]),
          transform: `translateY(${interpolate(cardSpring, [0, 1], [36, 0])}px)`,
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: 18,
          }}
        >
          <span
            style={{
              fontSize: 22,
              fontWeight: 800,
              letterSpacing: '0.12em',
              textTransform: 'uppercase',
              color: palette.isDark ? '#B8ECFF' : '#0052FF',
            }}
          >
            {scene.step} · {scene.badge}
          </span>
          {scene.metric ? (
            <span
              style={{
                fontSize: 26,
                fontWeight: 800,
                color: '#FFFFFF',
                backgroundColor: '#0052FF',
                padding: '8px 22px',
                borderRadius: 999,
              }}
            >
              {scene.metric}
            </span>
          ) : null}
        </div>

        <div
          style={{
            fontSize: 46,
            fontWeight: 800,
            color: palette.textPrimary,
            lineHeight: 1.14,
            marginBottom: 16,
          }}
        >
          {scene.title}
        </div>
        <div
          style={{
            fontSize: 30,
            fontWeight: 500,
            color: palette.textSecondary,
            lineHeight: 1.32,
          }}
        >
          {scene.subtitle}
        </div>
      </div>
    </div>
  );
};

/**
 * Visual Type 4: Focused Step Card with Smooth Camera Zoom & Progress (flow_zoom)
 */
const FlowZoomScene: React.FC<{
  scene: ReelScene;
  sceneIndex: number;
  totalScenes: number;
  palette: ThemePalette;
  localFrame: number;
  sceneDuration: number;
  fps: number;
}> = ({
  scene,
  sceneIndex,
  totalScenes,
  palette,
  localFrame,
  sceneDuration,
  fps,
}) => {
  const cardSpring = spring({
    frame: localFrame,
    fps,
    config: { damping: 14, stiffness: 145 },
  });
  const checkSpring = spring({
    frame: Math.max(0, localFrame - 10),
    fps,
    config: { damping: 11, stiffness: 190 },
  });

  const camScale = interpolate(localFrame, [0, sceneDuration], [0.96, 1.04], {
    extrapolateRight: 'clamp',
  });

  const stepNum = String(sceneIndex + 1).padStart(2, '0');
  const totalNum = String(totalScenes).padStart(2, '0');

  return (
    <div
      style={{
        width: '100%',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: 32,
        transform: `scale(${camScale})`,
      }}
    >
      {/* Step progress header */}
      <div
        style={{
          width: '100%',
          display: 'flex',
          flexDirection: 'column',
          gap: 14,
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <span
            style={{
              fontSize: 26,
              fontWeight: 800,
              color: palette.isDark ? '#B8ECFF' : '#0052FF',
              letterSpacing: '0.08em',
              textTransform: 'uppercase',
            }}
          >
            Paso {stepNum} de {totalNum}
          </span>
          <span
            style={{
              fontSize: 22,
              fontWeight: 700,
              color: palette.textMuted,
              letterSpacing: '0.1em',
              textTransform: 'uppercase',
            }}
          >
            {scene.badge}
          </span>
        </div>

        {/* Segmented progress bar */}
        <div style={{ display: 'flex', gap: 12 }}>
          {Array.from({ length: totalScenes }).map((_, idx) => {
            const isFilled = idx <= sceneIndex;
            return (
              <div
                key={idx}
                style={{
                  flex: 1,
                  height: 10,
                  borderRadius: 999,
                  backgroundColor: isFilled
                    ? '#0052FF'
                    : palette.isDark
                      ? 'rgba(148, 163, 184, 0.22)'
                      : 'rgba(4, 11, 26, 0.12)',
                  boxShadow:
                    idx === sceneIndex
                      ? '0 0 18px rgba(0, 82, 255, 0.65)'
                      : 'none',
                }}
              />
            );
          })}
        </div>
      </div>

      {/* Main Step Card */}
      <div
        style={{
          width: '100%',
          backgroundColor: palette.cardBg,
          border: `2.5px solid #0052FF`,
          borderRadius: 36,
          padding: '46px 42px',
          boxShadow: palette.cardShadow,
          display: 'flex',
          flexDirection: 'column',
          gap: 24,
          opacity: interpolate(cardSpring, [0, 1], [0, 1]),
          transform: `translateY(${interpolate(cardSpring, [0, 1], [34, 0])}px)`,
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          {/* Animated check circle */}
          <div
            style={{
              width: 92,
              height: 92,
              borderRadius: '50%',
              background: 'linear-gradient(135deg, #0052FF 0%, #1282FF 100%)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 48,
              fontWeight: 900,
              color: '#FFFFFF',
              boxShadow: '0 14px 36px rgba(0, 82, 255, 0.45)',
              transform: `scale(${interpolate(checkSpring, [0, 1], [0.5, 1])})`,
            }}
          >
            ✓
          </div>

          {scene.metric ? (
            <div
              style={{
                fontSize: 34,
                fontWeight: 900,
                color: palette.isDark ? '#FFFFFF' : '#0052FF',
                backgroundColor: palette.accentSoft,
                border: `2px solid ${palette.pillBorder}`,
                padding: '12px 28px',
                borderRadius: 999,
              }}
            >
              {scene.metric}
            </div>
          ) : null}
        </div>

        <div
          style={{
            fontSize: 50,
            fontWeight: 800,
            color: palette.textPrimary,
            lineHeight: 1.12,
            letterSpacing: '-0.02em',
          }}
        >
          {scene.title}
        </div>

        <div
          style={{
            fontSize: 32,
            fontWeight: 500,
            color: palette.textSecondary,
            lineHeight: 1.32,
          }}
        >
          {scene.subtitle}
        </div>
      </div>
    </div>
  );
};

export const FabSoftReel: React.FC<ReelCompositionProps> = (props) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();

  const isDark = props.theme !== 'reel_light_workflow';
  const palette = getPalette(isDark);

  const outroFrames = Math.round(fps * REEL_OUTRO_SECONDS);
  const mainEndFrame = Math.max(fps * 3, durationInFrames - outroFrames);
  const isOutro = frame >= mainEndFrame;

  const hookFrames =
    mainEndFrame >= fps * 5
      ? Math.round(fps * REEL_HOOK_SECONDS)
      : Math.max(Math.round(fps * 1.4), Math.floor(mainEndFrame * 0.25));

  const isHook = frame < hookFrames;
  const sceneCount = Math.max(1, props.scenes.length);
  const scenesWindowFrames = Math.max(fps, mainEndFrame - hookFrames);
  const framesPerScene = scenesWindowFrames / sceneCount;

  const sceneStartFrames = props.scenes.map(
    (_, idx) => hookFrames + Math.floor(idx * framesPerScene)
  );

  const activeSceneIdx = isHook
    ? -1
    : Math.min(
        sceneCount - 1,
        Math.max(0, Math.floor((frame - hookFrames) / framesPerScene))
      );

  const activeScene =
    activeSceneIdx >= 0 ? props.scenes[activeSceneIdx] : undefined;
  const activeSceneStart =
    activeSceneIdx >= 0 ? (sceneStartFrames[activeSceneIdx] ?? hookFrames) : 0;
  const localSceneFrame = Math.max(0, frame - activeSceneStart);
  const sceneDurationFrames = Math.max(15, Math.floor(framesPerScene));

  const currentMs = (frame / fps) * 1000;
  const karaoke = isOutro
    ? null
    : getKaraokeWindow(props.wordTimings, currentMs, 4);

  const progressPct = Math.min(
    100,
    (frame / Math.max(1, durationInFrames - 1)) * 100
  );

  const mainOpacity = interpolate(
    frame,
    [mainEndFrame - 10, mainEndFrame],
    [1, 0],
    { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }
  );

  const outroProgress = spring({
    frame: Math.max(0, frame - mainEndFrame),
    fps,
    config: { damping: 14, stiffness: 120 },
  });

  return (
    <AbsoluteFill
      style={{
        backgroundColor: palette.bg,
        fontFamily: FONT_STACK,
        color: palette.textPrimary,
        overflow: 'hidden',
      }}
    >
      {/* Multi-track Audio: 1. Voiceover */}
      {props.audioDataUri ? (
        <Audio src={props.audioDataUri} volume={1.0} />
      ) : null}

      {/* Multi-track Audio: 2. Looped Background Music */}
      {props.bgAudioDataUri ? (
        <Audio src={props.bgAudioDataUri} loop volume={0.1} />
      ) : null}

      {/* Multi-track Audio: 3. Whoosh SFX on every scene cut + outro */}
      {props.whooshDataUri
        ? sceneStartFrames.map((startFrame, idx) => (
            <Sequence
              key={`whoosh-scene-${idx}`}
              from={startFrame}
              durationInFrames={16}
            >
              <Audio src={props.whooshDataUri!} volume={0.25} />
            </Sequence>
          ))
        : null}
      {props.whooshDataUri && mainEndFrame < durationInFrames ? (
        <Sequence from={mainEndFrame} durationInFrames={16}>
          <Audio src={props.whooshDataUri} volume={0.25} />
        </Sequence>
      ) : null}

      {/* Multi-track Audio: 4. Pop SFX on chat bubbles & alert notifications */}
      {props.popDataUri
        ? props.scenes.map((scene, idx) => {
            const start = sceneStartFrames[idx] ?? hookFrames;
            const visualType = scene.visualType ?? 'flow_zoom';
            if (visualType === 'chat_mockup') {
              return (
                <React.Fragment key={`pop-chat-${idx}`}>
                  <Sequence from={start + 4} durationInFrames={12}>
                    <Audio src={props.popDataUri!} volume={0.22} />
                  </Sequence>
                  {start + 18 < mainEndFrame ? (
                    <Sequence from={start + 18} durationInFrames={12}>
                      <Audio src={props.popDataUri!} volume={0.22} />
                    </Sequence>
                  ) : null}
                </React.Fragment>
              );
            }
            if (visualType === 'alert_popup') {
              return (
                <Sequence
                  key={`pop-alert-${idx}`}
                  from={start + 4}
                  durationInFrames={12}
                >
                  <Audio src={props.popDataUri!} volume={0.22} />
                </Sequence>
              );
            }
            return null;
          })
        : null}

      {/* Background pattern */}
      <AbsoluteFill
        style={{
          backgroundImage: isDark
            ? 'linear-gradient(rgba(18, 130, 255, 0.08) 1px, transparent 1px), linear-gradient(90deg, rgba(18, 130, 255, 0.08) 1px, transparent 1px)'
            : 'radial-gradient(rgba(4, 11, 26, 0.1) 1.5px, transparent 1.5px)',
          backgroundSize: isDark ? '54px 54px' : '36px 36px',
        }}
      />

      {/* Ambient electric blue glow */}
      <div
        style={{
          position: 'absolute',
          top: isHook ? 240 : -160,
          left: '50%',
          transform: 'translateX(-50%)',
          width: 1020,
          height: 1020,
          borderRadius: '50%',
          background: isDark
            ? 'radial-gradient(circle, rgba(0, 82, 255, 0.34) 0%, rgba(18, 130, 255, 0.12) 44%, rgba(4, 11, 26, 0) 72%)'
            : 'radial-gradient(circle, rgba(0, 82, 255, 0.12) 0%, rgba(18, 130, 255, 0.04) 48%, rgba(250, 249, 246, 0) 74%)',
        }}
      />

      {/* Top progress bar */}
      <div
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          height: 9,
          backgroundColor: isDark
            ? 'rgba(255, 255, 255, 0.08)'
            : 'rgba(4, 11, 26, 0.08)',
        }}
      >
        <div
          style={{
            height: '100%',
            width: `${progressPct}%`,
            background: 'linear-gradient(90deg, #0052FF 0%, #1282FF 100%)',
          }}
        />
      </div>

      {/* Scene 0: Explosive Hook */}
      {isHook && !isOutro ? (
        <HookScene
          topTitle={props.topTitle}
          highlightWord={props.highlightWord}
          palette={palette}
          frame={frame}
          fps={fps}
          hookFrames={hookFrames}
        />
      ) : null}

      {/* Scenes 1..N: Full-screen dynamic cuts */}
      {!isHook && !isOutro && activeScene ? (
        <AbsoluteFill
          style={{
            opacity: mainOpacity,
            padding: '84px 64px 280px 64px',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
          }}
        >
          {/* Compact Top Brand Header */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 12,
                backgroundColor: palette.pillBg,
                border: `1.5px solid ${palette.pillBorder}`,
                padding: '10px 22px',
                borderRadius: 999,
              }}
            >
              <div
                style={{
                  width: 11,
                  height: 11,
                  borderRadius: '50%',
                  backgroundColor: '#1282FF',
                  boxShadow: '0 0 12px #1282FF',
                }}
              />
              <span
                style={{
                  fontSize: 26,
                  fontWeight: 800,
                  color: palette.textPrimary,
                }}
              >
                @fabsoft._
              </span>
            </div>

            <span
              style={{
                fontSize: 21,
                fontWeight: 700,
                color: palette.textMuted,
                letterSpacing: '0.12em',
                textTransform: 'uppercase',
              }}
            >
              {String(activeSceneIdx + 1).padStart(2, '0')} /{' '}
              {String(sceneCount).padStart(2, '0')}
            </span>
          </div>

          {/* Center Dynamic Visual Cut */}
          <div
            style={{
              flex: 1,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            {(activeScene.visualType ?? 'flow_zoom') === 'chat_mockup' ? (
              <ChatMockupScene
                scene={activeScene}
                palette={palette}
                localFrame={localSceneFrame}
                sceneDuration={sceneDurationFrames}
                fps={fps}
              />
            ) : (activeScene.visualType ?? 'flow_zoom') === 'big_metric' ? (
              <BigMetricScene
                scene={activeScene}
                palette={palette}
                localFrame={localSceneFrame}
                sceneDuration={sceneDurationFrames}
                fps={fps}
              />
            ) : (activeScene.visualType ?? 'flow_zoom') === 'alert_popup' ? (
              <AlertPopupScene
                scene={activeScene}
                palette={palette}
                localFrame={localSceneFrame}
                sceneDuration={sceneDurationFrames}
                fps={fps}
              />
            ) : (
              <FlowZoomScene
                scene={activeScene}
                sceneIndex={activeSceneIdx}
                totalScenes={sceneCount}
                palette={palette}
                localFrame={localSceneFrame}
                sceneDuration={sceneDurationFrames}
                fps={fps}
              />
            )}
          </div>
        </AbsoluteFill>
      ) : null}

      {/* Karaoke Subtitles (lower third, safe zone above IG buttons) */}
      {karaoke ? (
        <div
          style={{
            position: 'absolute',
            bottom: 145,
            left: 52,
            right: 52,
            display: 'flex',
            justifyContent: 'center',
            opacity: mainOpacity,
          }}
        >
          <div
            style={{
              backgroundColor: palette.subtitleBg,
              border: `1.5px solid ${palette.subtitleBorder}`,
              boxShadow: '0 16px 44px rgba(0, 0, 0, 0.55)',
              borderRadius: 28,
              padding: '20px 30px',
              display: 'flex',
              flexWrap: 'wrap',
              justifyContent: 'center',
              alignItems: 'center',
              gap: 14,
              maxWidth: 960,
            }}
          >
            {karaoke.words.map((item, idx) => {
              const isCurrent = idx === karaoke.activeIndex;
              const wordElapsedFrames = Math.max(
                0,
                ((currentMs - item.startMs) / 1000) * fps
              );
              const wordPop = isCurrent
                ? spring({
                    frame: wordElapsedFrames,
                    fps,
                    config: { damping: 12, stiffness: 260 },
                  })
                : 0;
              const activeScale = isCurrent
                ? interpolate(wordPop, [0, 1], [0.92, 1.07])
                : 1;

              return (
                <span
                  key={`${item.word}-${item.startMs}-${idx}`}
                  style={{
                    fontSize: 44,
                    fontWeight: 800,
                    lineHeight: 1.15,
                    color: isCurrent ? '#FFFFFF' : palette.subtitleText,
                    backgroundColor: isCurrent ? '#0052FF' : 'transparent',
                    padding: isCurrent ? '6px 18px' : '6px 4px',
                    borderRadius: 14,
                    display: 'inline-block',
                    transform: `scale(${activeScale})`,
                    boxShadow: isCurrent
                      ? '0 0 26px rgba(0, 82, 255, 0.72)'
                      : 'none',
                  }}
                >
                  {item.word}
                </span>
              );
            })}
          </div>
        </div>
      ) : null}

      {/* Outro CTA Screen (last 2.5s) */}
      {isOutro ? (
        <AbsoluteFill
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '0 80px',
            opacity: interpolate(outroProgress, [0, 1], [0, 1]),
            transform: `scale(${interpolate(outroProgress, [0, 1], [0.9, 1])})`,
          }}
        >
          <div
            style={{
              fontSize: 32,
              fontWeight: 800,
              color: isDark ? '#B8ECFF' : '#0052FF',
              letterSpacing: '0.14em',
              textTransform: 'uppercase',
              marginBottom: 24,
            }}
          >
            @fabsoft._
          </div>

          <div
            style={{
              fontSize: 66,
              fontWeight: 800,
              textAlign: 'center',
              lineHeight: 1.14,
              color: palette.textPrimary,
              marginBottom: 46,
            }}
          >
            {props.ctaText}
          </div>

          <div
            style={{
              backgroundColor: '#0052FF',
              color: '#FFFFFF',
              fontSize: 38,
              fontWeight: 800,
              padding: '22px 54px',
              borderRadius: 999,
              boxShadow: '0 18px 48px rgba(0, 82, 255, 0.5)',
              letterSpacing: '0.02em',
            }}
          >
            fabsoft.app
          </div>
        </AbsoluteFill>
      ) : null}
    </AbsoluteFill>
  );
};
