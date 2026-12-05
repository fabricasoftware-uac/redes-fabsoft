import React from 'react';
import {
  AbsoluteFill,
  Audio,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';
import type { WordTiming } from '../tts.js';
import {
  REEL_OUTRO_SECONDS,
  type ReelCompositionProps,
} from './types.js';

const FONT_STACK =
  '"Space Grotesk", "Inter", "DejaVu Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';

interface SubtitleWindow {
  words: WordTiming[];
  activeIndex: number;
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
    // Before first word starts, show first window if within 400ms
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

  return { words: slice, activeIndex };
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
          color: isDark ? '#FFFFFF' : '#0052FF',
          backgroundColor: isDark ? '#0052FF' : 'rgba(0, 82, 255, 0.12)',
          padding: isDark ? '4px 18px' : '2px 14px',
          borderRadius: 16,
          display: 'inline-block',
          boxShadow: isDark ? '0 0 28px rgba(0, 82, 255, 0.55)' : 'none',
        }}
      >
        {highlightWord}
      </span>
      {after}
    </>
  );
}

const DarkPipelineReel: React.FC<{
  props: ReelCompositionProps;
  frame: number;
  fps: number;
  durationInFrames: number;
}> = ({ props, frame, fps, durationInFrames }) => {
  const outroFrames = Math.round(fps * REEL_OUTRO_SECONDS);
  const mainEndFrame = Math.max(fps * 2, durationInFrames - outroFrames);
  const isOutro = frame >= mainEndFrame;

  const sceneCount = Math.max(1, props.scenes.length);
  const framesPerScene = mainEndFrame / sceneCount;
  const activeSceneIdx = Math.min(
    sceneCount - 1,
    Math.floor(frame / framesPerScene)
  );

  const currentMs = (frame / fps) * 1000;
  const karaoke = isOutro ? null : getKaraokeWindow(props.wordTimings, currentMs, 4);

  const headerOpacity = interpolate(frame, [0, 12], [0, 1], {
    extrapolateRight: 'clamp',
  });
  const mainOpacity = interpolate(
    frame,
    [mainEndFrame - 12, mainEndFrame],
    [1, 0],
    { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }
  );
  const outroProgress = spring({
    frame: Math.max(0, frame - mainEndFrame),
    fps,
    config: { damping: 14, stiffness: 120 },
  });

  const progressPct = Math.min(100, (frame / Math.max(1, durationInFrames - 1)) * 100);

  return (
    <AbsoluteFill
      style={{
        backgroundColor: '#040B1A',
        fontFamily: FONT_STACK,
        color: '#F5F7FA',
        overflow: 'hidden',
      }}
    >
      {/* Subtle technical grid */}
      <AbsoluteFill
        style={{
          backgroundImage:
            'linear-gradient(rgba(18, 130, 255, 0.08) 1px, transparent 1px), linear-gradient(90deg, rgba(18, 130, 255, 0.08) 1px, transparent 1px)',
          backgroundSize: '54px 54px',
        }}
      />

      {/* Radial electric blue glow */}
      <div
        style={{
          position: 'absolute',
          top: -180,
          left: '50%',
          transform: 'translateX(-50%)',
          width: 980,
          height: 980,
          borderRadius: '50%',
          background:
            'radial-gradient(circle, rgba(0, 82, 255, 0.34) 0%, rgba(18, 130, 255, 0.12) 42%, rgba(4, 11, 26, 0) 72%)',
        }}
      />

      {/* Top progress bar */}
      <div
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          height: 8,
          backgroundColor: 'rgba(255, 255, 255, 0.08)',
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

      {/* Main animated pipeline */}
      <AbsoluteFill
        style={{
          opacity: mainOpacity,
          padding: '88px 64px 220px 64px',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'flex-start',
        }}
      >
        {/* Top brand bar */}
        <div
          style={{
            opacity: headerOpacity,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: 34,
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 14,
              backgroundColor: 'rgba(0, 82, 255, 0.18)',
              border: '1px solid rgba(18, 130, 255, 0.45)',
              padding: '10px 22px',
              borderRadius: 999,
            }}
          >
            <div
              style={{
                width: 12,
                height: 12,
                borderRadius: '50%',
                backgroundColor: '#1282FF',
                boxShadow: '0 0 12px #1282FF',
              }}
            />
            <span
              style={{
                fontSize: 28,
                fontWeight: 700,
                letterSpacing: '0.02em',
                color: '#FFFFFF',
              }}
            >
              @fabsoft._
            </span>
          </div>

          <span
            style={{
              fontSize: 22,
              fontWeight: 600,
              color: '#94A3B8',
              letterSpacing: '0.12em',
              textTransform: 'uppercase',
            }}
          >
            SISTEMA EN VIVO
          </span>
        </div>

        {/* Fixed top hook title */}
        <div
          style={{
            opacity: headerOpacity,
            fontSize: 58,
            fontWeight: 800,
            lineHeight: 1.14,
            letterSpacing: '-0.025em',
            color: '#FFFFFF',
            marginBottom: 42,
          }}
        >
          {renderHighlightedTitle(props.topTitle, props.highlightWord, true)}
        </div>

        {/* Connected pipeline nodes */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 0,
            flex: 1,
            justifyContent: 'center',
          }}
        >
          {props.scenes.map((scene, index) => {
            const sceneStartFrame = Math.floor(index * framesPerScene);
            const isActive = index === activeSceneIdx;
            const isCompleted = index < activeSceneIdx;

            const pop = spring({
              frame: Math.max(0, frame - sceneStartFrame),
              fps,
              config: { damping: 14, stiffness: 160 },
            });

            const cardScale = isActive
              ? interpolate(pop, [0, 1], [0.95, 1.025])
              : isCompleted
                ? 0.99
                : 0.96;

            const cardOpacity = isActive ? 1 : isCompleted ? 0.82 : 0.44;
            const connectorFill = isCompleted
              ? 1
              : isActive
                ? interpolate(
                    frame - sceneStartFrame,
                    [0, Math.max(10, framesPerScene * 0.7)],
                    [0, 1],
                    { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }
                  )
                : 0;

            return (
              <React.Fragment key={`${scene.step}-${index}`}>
                <div
                  style={{
                    transform: `scale(${cardScale})`,
                    opacity: cardOpacity,
                    backgroundColor: isActive
                      ? 'rgba(10, 26, 58, 0.96)'
                      : 'rgba(12, 22, 42, 0.72)',
                    border: isActive
                      ? '2.5px solid #1282FF'
                      : isCompleted
                        ? '1.5px solid rgba(18, 130, 255, 0.45)'
                        : '1.5px solid rgba(148, 163, 184, 0.2)',
                    boxShadow: isActive
                      ? '0 14px 44px rgba(0, 82, 255, 0.36), inset 0 0 24px rgba(18, 130, 255, 0.14)'
                      : 'none',
                    borderRadius: 26,
                    padding: '24px 28px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 24,
                  }}
                >
                  {/* Step circle */}
                  <div
                    style={{
                      width: 68,
                      height: 68,
                      borderRadius: 20,
                      backgroundColor: isActive
                        ? '#0052FF'
                        : isCompleted
                          ? 'rgba(0, 82, 255, 0.32)'
                          : 'rgba(148, 163, 184, 0.14)',
                      border: isActive
                        ? '2px solid #B8ECFF'
                        : '1px solid rgba(184, 236, 255, 0.25)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: 28,
                      fontWeight: 800,
                      color: '#FFFFFF',
                      flexShrink: 0,
                    }}
                  >
                    {scene.step}
                  </div>

                  {/* Content */}
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 12,
                        marginBottom: 6,
                      }}
                    >
                      <span
                        style={{
                          fontSize: 19,
                          fontWeight: 700,
                          letterSpacing: '0.1em',
                          textTransform: 'uppercase',
                          color: isActive ? '#B8ECFF' : '#64748B',
                        }}
                      >
                        {scene.badge}
                      </span>
                      {scene.metric ? (
                        <span
                          style={{
                            fontSize: 20,
                            fontWeight: 800,
                            color: isActive ? '#FFFFFF' : '#94A3B8',
                            backgroundColor: isActive
                              ? 'rgba(0, 82, 255, 0.65)'
                              : 'rgba(148, 163, 184, 0.14)',
                            padding: '4px 14px',
                            borderRadius: 999,
                          }}
                        >
                          {scene.metric}
                        </span>
                      ) : null}
                    </div>

                    <div
                      style={{
                        fontSize: 33,
                        fontWeight: 800,
                        color: '#FFFFFF',
                        lineHeight: 1.15,
                        marginBottom: 6,
                      }}
                    >
                      {scene.title}
                    </div>

                    <div
                      style={{
                        fontSize: 24,
                        fontWeight: 500,
                        color: isActive ? '#CBD5E1' : '#94A3B8',
                        lineHeight: 1.28,
                      }}
                    >
                      {scene.subtitle}
                    </div>
                  </div>
                </div>

                {/* Animated connector line between nodes */}
                {index < props.scenes.length - 1 ? (
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'flex-start',
                      paddingLeft: 60,
                      height: 30,
                    }}
                  >
                    <div
                      style={{
                        width: 4,
                        height: '100%',
                        backgroundColor: 'rgba(148, 163, 184, 0.22)',
                        position: 'relative',
                        overflow: 'hidden',
                        borderRadius: 2,
                      }}
                    >
                      <div
                        style={{
                          position: 'absolute',
                          top: 0,
                          left: 0,
                          right: 0,
                          height: `${connectorFill * 100}%`,
                          background: 'linear-gradient(180deg, #0052FF, #1282FF)',
                        }}
                      />
                    </div>
                  </div>
                ) : null}
              </React.Fragment>
            );
          })}
        </div>
      </AbsoluteFill>

      {/* Karaoke subtitles (lower third, safe zone above IG buttons) */}
      {karaoke ? (
        <div
          style={{
            position: 'absolute',
            bottom: 150,
            left: 52,
            right: 52,
            display: 'flex',
            justifyContent: 'center',
            opacity: mainOpacity,
          }}
        >
          <div
            style={{
              backgroundColor: 'rgba(4, 11, 26, 0.88)',
              border: '1.5px solid rgba(18, 130, 255, 0.45)',
              boxShadow: '0 14px 40px rgba(0, 0, 0, 0.55)',
              borderRadius: 26,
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
              return (
                <span
                  key={`${item.word}-${item.startMs}-${idx}`}
                  style={{
                    fontSize: 44,
                    fontWeight: 800,
                    lineHeight: 1.15,
                    color: isCurrent ? '#FFFFFF' : '#CBD5E1',
                    backgroundColor: isCurrent ? '#0052FF' : 'transparent',
                    padding: isCurrent ? '6px 18px' : '6px 4px',
                    borderRadius: 14,
                    boxShadow: isCurrent
                      ? '0 0 24px rgba(0, 82, 255, 0.7)'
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

      {/* Outro CTA screen (last 2.5s) */}
      {isOutro ? (
        <AbsoluteFill
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '0 80px',
            opacity: interpolate(outroProgress, [0, 1], [0, 1]),
            transform: `scale(${interpolate(outroProgress, [0, 1], [0.92, 1])})`,
          }}
        >
          <div
            style={{
              fontSize: 32,
              fontWeight: 700,
              color: '#B8ECFF',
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
              color: '#FFFFFF',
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
              boxShadow: '0 16px 48px rgba(0, 82, 255, 0.55)',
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

const LightWorkflowReel: React.FC<{
  props: ReelCompositionProps;
  frame: number;
  fps: number;
  durationInFrames: number;
}> = ({ props, frame, fps, durationInFrames }) => {
  const outroFrames = Math.round(fps * REEL_OUTRO_SECONDS);
  const mainEndFrame = Math.max(fps * 2, durationInFrames - outroFrames);
  const isOutro = frame >= mainEndFrame;

  const sceneCount = Math.max(1, props.scenes.length);
  const framesPerScene = mainEndFrame / sceneCount;
  const activeSceneIdx = Math.min(
    sceneCount - 1,
    Math.floor(frame / framesPerScene)
  );

  const currentMs = (frame / fps) * 1000;
  const karaoke = isOutro ? null : getKaraokeWindow(props.wordTimings, currentMs, 4);

  const headerOpacity = interpolate(frame, [0, 12], [0, 1], {
    extrapolateRight: 'clamp',
  });
  const mainOpacity = interpolate(
    frame,
    [mainEndFrame - 12, mainEndFrame],
    [1, 0],
    { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }
  );
  const outroProgress = spring({
    frame: Math.max(0, frame - mainEndFrame),
    fps,
    config: { damping: 14, stiffness: 120 },
  });

  const progressPct = Math.min(100, (frame / Math.max(1, durationInFrames - 1)) * 100);

  return (
    <AbsoluteFill
      style={{
        backgroundColor: '#FAF9F6',
        fontFamily: FONT_STACK,
        color: '#040B1A',
        overflow: 'hidden',
      }}
    >
      {/* Subtle dot grid */}
      <AbsoluteFill
        style={{
          backgroundImage:
            'radial-gradient(rgba(4, 11, 26, 0.11) 1.5px, transparent 1.5px)',
          backgroundSize: '36px 36px',
        }}
      />

      {/* Top progress bar */}
      <div
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          height: 8,
          backgroundColor: 'rgba(4, 11, 26, 0.08)',
        }}
      >
        <div
          style={{
            height: '100%',
            width: `${progressPct}%`,
            backgroundColor: '#0052FF',
          }}
        />
      </div>

      {/* Main workflow checklist */}
      <AbsoluteFill
        style={{
          opacity: mainOpacity,
          padding: '88px 64px 220px 64px',
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        {/* Brand header */}
        <div
          style={{
            opacity: headerOpacity,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: 32,
          }}
        >
          <span
            style={{
              fontSize: 28,
              fontWeight: 800,
              color: '#040B1A',
              backgroundColor: '#FFFFFF',
              border: '1.5px solid rgba(4, 11, 26, 0.1)',
              padding: '10px 24px',
              borderRadius: 999,
              boxShadow: '0 6px 20px rgba(4, 11, 26, 0.05)',
            }}
          >
            @fabsoft._
          </span>

          <span
            style={{
              fontSize: 22,
              fontWeight: 700,
              color: '#0052FF',
              letterSpacing: '0.1em',
              textTransform: 'uppercase',
            }}
          >
            WORKFLOW PASO A PASO
          </span>
        </div>

        {/* Giant fixed top headline */}
        <div
          style={{
            opacity: headerOpacity,
            fontSize: 60,
            fontWeight: 800,
            lineHeight: 1.12,
            letterSpacing: '-0.03em',
            color: '#040B1A',
            marginBottom: 42,
          }}
        >
          {renderHighlightedTitle(props.topTitle, props.highlightWord, false)}
        </div>

        {/* Clean white cards with animated vertical connector + blue check */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            flex: 1,
            justifyContent: 'center',
          }}
        >
          {props.scenes.map((scene, index) => {
            const sceneStartFrame = Math.floor(index * framesPerScene);
            const isActive = index === activeSceneIdx;
            const isChecked = index <= activeSceneIdx;

            const pop = spring({
              frame: Math.max(0, frame - sceneStartFrame),
              fps,
              config: { damping: 14, stiffness: 160 },
            });

            const cardScale = isActive
              ? interpolate(pop, [0, 1], [0.96, 1.02])
              : 1;
            const cardOpacity = isChecked ? 1 : 0.52;

            const connectorFill =
              index < activeSceneIdx
                ? 1
                : isActive
                  ? interpolate(
                      frame - sceneStartFrame,
                      [0, Math.max(10, framesPerScene * 0.7)],
                      [0, 1],
                      { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }
                    )
                  : 0;

            return (
              <React.Fragment key={`${scene.step}-${index}`}>
                <div
                  style={{
                    transform: `scale(${cardScale})`,
                    opacity: cardOpacity,
                    backgroundColor: '#FFFFFF',
                    border: isActive
                      ? '2.5px solid #0052FF'
                      : '1.5px solid rgba(4, 11, 26, 0.1)',
                    boxShadow: isActive
                      ? '0 18px 40px rgba(0, 82, 255, 0.14)'
                      : '0 6px 20px rgba(4, 11, 26, 0.04)',
                    borderRadius: 26,
                    padding: '24px 28px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 24,
                  }}
                >
                  {/* Animated check / step circle */}
                  <div
                    style={{
                      width: 66,
                      height: 66,
                      borderRadius: '50%',
                      backgroundColor: isChecked ? '#0052FF' : '#F1F5F9',
                      border: isChecked
                        ? '2px solid #0052FF'
                        : '2px solid #CBD5E1',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: isChecked ? 34 : 26,
                      fontWeight: 800,
                      color: isChecked ? '#FFFFFF' : '#64748B',
                      flexShrink: 0,
                      boxShadow: isActive
                        ? '0 8px 22px rgba(0, 82, 255, 0.35)'
                        : 'none',
                    }}
                  >
                    {isChecked ? '✓' : scene.step}
                  </div>

                  {/* Card body */}
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 12,
                        marginBottom: 6,
                      }}
                    >
                      <span
                        style={{
                          fontSize: 19,
                          fontWeight: 700,
                          letterSpacing: '0.08em',
                          textTransform: 'uppercase',
                          color: isActive ? '#0052FF' : '#64748B',
                        }}
                      >
                        {scene.step} · {scene.badge}
                      </span>
                      {scene.metric ? (
                        <span
                          style={{
                            fontSize: 20,
                            fontWeight: 800,
                            color: '#0052FF',
                            backgroundColor: 'rgba(0, 82, 255, 0.1)',
                            padding: '4px 14px',
                            borderRadius: 999,
                          }}
                        >
                          {scene.metric}
                        </span>
                      ) : null}
                    </div>

                    <div
                      style={{
                        fontSize: 33,
                        fontWeight: 800,
                        color: '#040B1A',
                        lineHeight: 1.15,
                        marginBottom: 6,
                      }}
                    >
                      {scene.title}
                    </div>

                    <div
                      style={{
                        fontSize: 24,
                        fontWeight: 500,
                        color: '#475569',
                        lineHeight: 1.28,
                      }}
                    >
                      {scene.subtitle}
                    </div>
                  </div>
                </div>

                {/* Vertical animated connector */}
                {index < props.scenes.length - 1 ? (
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'flex-start',
                      paddingLeft: 59,
                      height: 30,
                    }}
                  >
                    <div
                      style={{
                        width: 4,
                        height: '100%',
                        backgroundColor: 'rgba(4, 11, 26, 0.1)',
                        position: 'relative',
                        overflow: 'hidden',
                        borderRadius: 2,
                      }}
                    >
                      <div
                        style={{
                          position: 'absolute',
                          top: 0,
                          left: 0,
                          right: 0,
                          height: `${connectorFill * 100}%`,
                          backgroundColor: '#0052FF',
                        }}
                      />
                    </div>
                  </div>
                ) : null}
              </React.Fragment>
            );
          })}
        </div>
      </AbsoluteFill>

      {/* Clean white pill karaoke subtitles */}
      {karaoke ? (
        <div
          style={{
            position: 'absolute',
            bottom: 150,
            left: 52,
            right: 52,
            display: 'flex',
            justifyContent: 'center',
            opacity: mainOpacity,
          }}
        >
          <div
            style={{
              backgroundColor: '#FFFFFF',
              border: '2px solid rgba(4, 11, 26, 0.1)',
              boxShadow: '0 16px 40px rgba(4, 11, 26, 0.12)',
              borderRadius: 999,
              padding: '20px 36px',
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
              return (
                <span
                  key={`${item.word}-${item.startMs}-${idx}`}
                  style={{
                    fontSize: 44,
                    fontWeight: 800,
                    lineHeight: 1.15,
                    color: isCurrent ? '#FFFFFF' : '#1E242E',
                    backgroundColor: isCurrent ? '#0052FF' : 'transparent',
                    padding: isCurrent ? '6px 18px' : '6px 4px',
                    borderRadius: 999,
                  }}
                >
                  {item.word}
                </span>
              );
            })}
          </div>
        </div>
      ) : null}

      {/* Clean light outro screen (last 2.5s) */}
      {isOutro ? (
        <AbsoluteFill
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '0 80px',
            opacity: interpolate(outroProgress, [0, 1], [0, 1]),
            transform: `scale(${interpolate(outroProgress, [0, 1], [0.92, 1])})`,
          }}
        >
          <div
            style={{
              fontSize: 32,
              fontWeight: 800,
              color: '#0052FF',
              letterSpacing: '0.12em',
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
              color: '#040B1A',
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
              boxShadow: '0 16px 36px rgba(0, 82, 255, 0.28)',
            }}
          >
            fabsoft.app
          </div>
        </AbsoluteFill>
      ) : null}
    </AbsoluteFill>
  );
};

export const FabSoftReel: React.FC<ReelCompositionProps> = (props) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();

  return (
    <AbsoluteFill>
      {props.audioDataUri ? <Audio src={props.audioDataUri} /> : null}
      {props.theme === 'reel_light_workflow' ? (
        <LightWorkflowReel
          props={props}
          frame={frame}
          fps={fps}
          durationInFrames={durationInFrames}
        />
      ) : (
        <DarkPipelineReel
          props={props}
          frame={frame}
          fps={fps}
          durationInFrames={durationInFrames}
        />
      )}
    </AbsoluteFill>
  );
};
