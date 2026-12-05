import React from 'react';
import { Composition } from 'remotion';
import { FabSoftReel } from './FabSoftReel.js';
import {
  DEFAULT_REEL_PROPS,
  REEL_COMPOSITION_ID,
  REEL_FPS,
  REEL_HEIGHT,
  REEL_WIDTH,
  type ReelCompositionProps,
} from './types.js';

export const RemotionRoot: React.FC = () => {
  return (
    <Composition
      id={REEL_COMPOSITION_ID}
      component={FabSoftReel}
      durationInFrames={DEFAULT_REEL_PROPS.durationInFrames}
      fps={REEL_FPS}
      width={REEL_WIDTH}
      height={REEL_HEIGHT}
      defaultProps={DEFAULT_REEL_PROPS}
      calculateMetadata={({ props }: { props: ReelCompositionProps }) => {
        const fps = props.fps > 0 ? props.fps : REEL_FPS;
        const durationInFrames = Math.max(90, Math.round(props.durationInFrames));
        return {
          durationInFrames,
          fps,
          width: REEL_WIDTH,
          height: REEL_HEIGHT,
        };
      }}
    />
  );
};
