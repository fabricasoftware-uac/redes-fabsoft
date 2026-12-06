import { randomUUID } from 'node:crypto';
import { access, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { bundle } from '@remotion/bundler';
import { renderMedia, selectComposition } from '@remotion/renderer';
import { getReelAudioAssets } from './audioAssets.js';
import {
  REEL_COMPOSITION_ID,
  REEL_FPS,
  REEL_OUTRO_SECONDS,
  type ReelCompositionProps,
} from './remotion/types.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, '../..');
const PREBUILT_BUNDLE_DIR = path.join(PROJECT_ROOT, 'dist', 'remotion-bundle');
const REMOTION_ENTRY_POINT = path.join(
  PROJECT_ROOT,
  'src',
  'reel',
  'remotion',
  'index.ts'
);

let cachedServeUrl: string | null = null;

async function pathExists(targetPath: string): Promise<boolean> {
  try {
    await access(targetPath);
    return true;
  } catch {
    return false;
  }
}

async function resolveRemotionServeUrl(): Promise<string> {
  if (cachedServeUrl) {
    return cachedServeUrl;
  }

  const prebuiltIndexHtml = path.join(PREBUILT_BUNDLE_DIR, 'index.html');
  if (await pathExists(prebuiltIndexHtml)) {
    cachedServeUrl = PREBUILT_BUNDLE_DIR;
    return cachedServeUrl;
  }

  // Fallback for local dev when `npm run bundle:remotion` hasn't been executed yet
  cachedServeUrl = await bundle({
    entryPoint: REMOTION_ENTRY_POINT,
    webpackOverride: (config) => ({
      ...config,
      resolve: {
        ...config.resolve,
        extensionAlias: {
          '.js': ['.ts', '.tsx', '.js'],
          '.jsx': ['.tsx', '.jsx'],
        },
      },
    }),
  });
  return cachedServeUrl;
}

export const MAX_REEL_DURATION_SECONDS = 45;

export function computeReelDurationInFrames(
  audioDurationMs: number,
  fps: number = REEL_FPS
): number {
  const totalSeconds = Math.min(
    MAX_REEL_DURATION_SECONDS,
    audioDurationMs / 1000 + REEL_OUTRO_SECONDS
  );
  return Math.max(Math.round(fps * 4), Math.ceil(totalSeconds * fps));
}

export async function renderReelVideo(
  inputProps: ReelCompositionProps
): Promise<Buffer> {
  const needsProductionAudio =
    inputProps.bgAudioDataUri === undefined ||
    inputProps.whooshDataUri === undefined ||
    inputProps.popDataUri === undefined;

  let resolvedProps: ReelCompositionProps = inputProps;
  if (needsProductionAudio) {
    const assets = await getReelAudioAssets();
    resolvedProps = {
      ...inputProps,
      bgAudioDataUri:
        inputProps.bgAudioDataUri !== undefined
          ? inputProps.bgAudioDataUri
          : assets.bgMusicDataUri,
      whooshDataUri:
        inputProps.whooshDataUri !== undefined
          ? inputProps.whooshDataUri
          : assets.whooshDataUri,
      popDataUri:
        inputProps.popDataUri !== undefined
          ? inputProps.popDataUri
          : assets.popDataUri,
    };
  }

  const serveUrl = await resolveRemotionServeUrl();
  const composition = await selectComposition({
    serveUrl,
    id: REEL_COMPOSITION_ID,
    inputProps: resolvedProps,
    chromiumOptions: {
      enableMultiProcessOnLinux: true,
    },
  });

  const tempOutputPath = path.join(
    os.tmpdir(),
    `fabsoft-reel-${randomUUID()}.mp4`
  );

  try {
    await renderMedia({
      composition,
      serveUrl,
      codec: 'h264',
      outputLocation: tempOutputPath,
      inputProps: resolvedProps,
      concurrency: 1,
      chromiumOptions: {
        enableMultiProcessOnLinux: true,
      },
    });

    return await readFile(tempOutputPath);
  } finally {
    await rm(tempOutputPath, { force: true }).catch(() => {});
  }
}
