import { randomUUID } from 'node:crypto';
import { getAIProvider } from '../ai/provider.js';
import { runReelScriptAgent } from '../ai/reelScriptAgent.js';
import type { ReelTheme } from '../ai/schemas.js';
import { BRAND_KIT } from '../config/brandKit.js';
import { requireEnv } from '../config/env.js';
import {
  createPost,
  getPostById,
  getRecentTopics,
  setTelegramMessageId,
  updatePostCopy,
  updatePostMedia,
  type SocialPost,
} from '../db/postsRepository.js';
import { getMediaStorage } from '../media/storage.js';
import { REEL_FPS } from '../reel/remotion/types.js';
import { computeReelDurationInFrames, renderReelVideo } from '../reel/renderer.js';
import { synthesizeSpeechWithTimings } from '../reel/tts.js';
import {
  escapeHtml,
  getTelegramClient,
  type InlineKeyboardMarkup,
} from '../telegram/telegramClient.js';
import { buildInstagramCaption } from './generatePost.js';

export function buildReelApprovalKeyboard(postId: string): InlineKeyboardMarkup {
  return {
    inline_keyboard: [
      [
        { text: '✅ Aprobar Reel', callback_data: `approve:${postId}` },
        { text: '❌ Descartar', callback_data: `discard:${postId}` },
      ],
      [
        { text: '🔄 Regenerar Reel', callback_data: `regen_reel:${postId}` },
        { text: '✏️ Editar Copy', callback_data: `edit_copy:${postId}` },
      ],
    ],
  };
}

function buildReelVideoKey(id: string): string {
  const now = new Date();
  const ym = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
  return `reels/${ym}/${id}-${randomUUID().slice(0, 8)}.mp4`;
}

function formatTelegramReelCaption(post: SocialPost): {
  videoCaption: string;
  overflowFullCaption: string | null;
} {
  const pillarLabel = BRAND_KIT.pillars[post.pillar].label;
  const header = [
    `<b>🎬 Propuesta Reel FabSoft (9:16)</b>`,
    `<b>Pilar:</b> ${escapeHtml(pillarLabel)} · <b>Estilo:</b> <code>${escapeHtml(post.template)}</code>`,
    `<b>Gancho:</b> ${escapeHtml(post.headline)}`,
    '',
  ].join('\n');

  const fullBody = escapeHtml(buildInstagramCaption(post));
  const combined = `${header}${fullBody}`;

  if (combined.length <= 1020) {
    return { videoCaption: combined, overflowFullCaption: null };
  }

  const maxBodyLen = Math.max(100, 1000 - header.length);
  const truncatedBody = `${fullBody.slice(0, maxBodyLen)}…`;
  return {
    videoCaption: `${header}${truncatedBody}\n\n<i>(Caption completo en el siguiente mensaje)</i>`,
    overflowFullCaption: `<b>📝 Caption completo del Reel:</b>\n\n${fullBody}`,
  };
}

export async function sendReelPreviewToTelegram(
  post: SocialPost,
  chatId?: string | number
): Promise<SocialPost> {
  const telegram = getTelegramClient();
  const targetChatId = chatId ?? requireEnv('TELEGRAM_CHAT_ID');
  const videoUrl = post.mediaUrls[0];

  if (!videoUrl) {
    throw new Error(`Reel post ${post.id} has no video URL to preview`);
  }

  const { videoCaption, overflowFullCaption } = formatTelegramReelCaption(post);

  const sent = await telegram.sendVideo({
    chatId: targetChatId,
    video: videoUrl,
    caption: videoCaption,
    parseMode: 'HTML',
    replyMarkup: buildReelApprovalKeyboard(post.id),
  });

  if (overflowFullCaption) {
    await telegram.sendMessage({
      chatId: targetChatId,
      text: overflowFullCaption,
      parseMode: 'HTML',
      replyToMessageId: sent.message_id,
    });
  }

  const updated = await setTelegramMessageId(post.id, sent.message_id);
  return updated ?? post;
}

export async function generateAndSendReel(
  topic: string | null,
  options?: { preferredTheme?: ReelTheme | null; chatId?: string | number }
): Promise<SocialPost> {
  const ai = getAIProvider();
  const storage = getMediaStorage();

  // 1. Recent topics for anti-repetition
  const recentTopics = await getRecentTopics(15);

  // 2. Reel Script Agent
  const script = await runReelScriptAgent(ai, {
    topic,
    preferredTheme: options?.preferredTheme ?? null,
    recentTopics,
  });

  // 3. Edge TTS synthesis with word-level karaoke timestamps
  const speech = await synthesizeSpeechWithTimings(script.narration);
  const durationInFrames = computeReelDurationInFrames(speech.durationMs, REEL_FPS);

  // 4. Render 9:16 H.264 MP4 via Remotion
  const videoBuffer = await renderReelVideo({
    theme: script.theme,
    topTitle: script.topTitle,
    highlightWord: script.highlightWord,
    scenes: script.scenes,
    ctaText: script.ctaText,
    wordTimings: speech.wordTimings,
    audioDataUri: speech.audioDataUri,
    durationInFrames,
    fps: REEL_FPS,
  });

  // 5. Upload MP4 to Cloudflare R2
  const videoKey = buildReelVideoKey(randomUUID().slice(0, 8));
  const publicVideoUrl = await storage.uploadVideo(videoKey, videoBuffer);

  // 6. Persist in PostgreSQL with mediaType: 'reel'
  const post = await createPost({
    platform: 'instagram',
    mediaType: 'reel',
    pillar: script.pillar,
    audience: script.audience,
    toneMode: script.toneMode,
    template: script.theme,
    topic: script.topic,
    headline: script.topTitle,
    subheadline: script.ctaText,
    highlightPhrase: script.highlightWord,
    caption: script.caption,
    hashtags: script.hashtags,
    visualConcept: `Reel 9:16 (${script.theme}, ${(durationInFrames / REEL_FPS).toFixed(1)}s, voz ${speech.voice})`,
    imagePrompt: null,
    mediaUrls: [publicVideoUrl],
    status: 'pending_approval',
  });

  // 7. Send video + HITL approval buttons to Telegram
  return sendReelPreviewToTelegram(post, options?.chatId);
}

export async function regenerateReel(
  postId: string,
  chatId?: string | number
): Promise<SocialPost> {
  const existing = await getPostById(postId);
  if (!existing) {
    throw new Error(`Reel post ${postId} not found`);
  }

  const ai = getAIProvider();
  const storage = getMediaStorage();
  const recentTopics = await getRecentTopics(15);

  const preferredTheme: ReelTheme =
    existing.template === 'reel_light_workflow'
      ? 'reel_light_workflow'
      : 'reel_dark_pipeline';

  const script = await runReelScriptAgent(ai, {
    topic: existing.topic,
    preferredTheme,
    recentTopics,
    feedback: `El gancho anterior era "${existing.headline}". Genera un guion y nodos más potentes y dinámicos manteniendo el estilo ${preferredTheme}.`,
  });

  const speech = await synthesizeSpeechWithTimings(script.narration);
  const durationInFrames = computeReelDurationInFrames(speech.durationMs, REEL_FPS);

  const videoBuffer = await renderReelVideo({
    theme: script.theme,
    topTitle: script.topTitle,
    highlightWord: script.highlightWord,
    scenes: script.scenes,
    ctaText: script.ctaText,
    wordTimings: speech.wordTimings,
    audioDataUri: speech.audioDataUri,
    durationInFrames,
    fps: REEL_FPS,
  });

  const publicVideoUrl = await storage.uploadVideo(
    buildReelVideoKey(existing.id),
    videoBuffer
  );

  await updatePostCopy(existing.id, {
    headline: script.topTitle,
    subheadline: script.ctaText,
    highlightPhrase: script.highlightWord,
    caption: script.caption,
    hashtags: script.hashtags,
    visualConcept: `Reel 9:16 (${script.theme}, ${(durationInFrames / REEL_FPS).toFixed(1)}s, voz ${speech.voice})`,
  });

  const updated = await updatePostMedia(existing.id, {
    mediaUrls: [publicVideoUrl],
  });

  if (!updated) {
    throw new Error(`Failed to update regenerated reel ${existing.id}`);
  }

  return sendReelPreviewToTelegram(updated, chatId);
}
