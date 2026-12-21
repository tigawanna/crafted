import { linearTiming, springTiming, TransitionSeries } from "@remotion/transitions";
import { fade } from "@remotion/transitions/fade";
import { slide } from "@remotion/transitions/slide";
import type React from "react";
import { useVideoConfig } from "remotion";
import { Assistant } from "./scenes/Assistant";
import { Devices } from "./scenes/Devices";
import { Diff } from "./scenes/Diff";
import { EndCard } from "./scenes/EndCard";
import { Hook } from "./scenes/Hook";
import { Montage } from "./scenes/Montage";
import { Pdf } from "./scenes/Pdf";
import { Prompt } from "./scenes/Prompt";
import { Review } from "./scenes/Review";
import { Sections } from "./scenes/Sections";
import { TitleCard } from "./scenes/TitleCard";

// Scene lengths in seconds. Each transition overlaps its two scenes, so the
// total is the sum of scenes minus the sum of transitions (see Root.tsx).
export const sceneSeconds = {
  hook: 5,
  title: 3,
  sections: 7,
  prompt: 6,
  diff: 6,
  review: 7,
  assistant: 6,
  pdf: 5,
  devices: 8,
  montage: 7,
  end: 5,
};
export const transitionFrames = 16;
export const transitionCount = 10;

const T = transitionFrames;
const slideIn = {
  presentation: slide({ direction: "from-right" }),
  timing: springTiming({ config: { damping: 200 }, durationInFrames: T }),
};
const fadeIn = { presentation: fade(), timing: linearTiming({ durationInFrames: T }) };

export const Promo: React.FC = () => {
  const { fps } = useVideoConfig();
  return (
    <TransitionSeries>
      <TransitionSeries.Sequence name="Hook" durationInFrames={sceneSeconds.hook * fps}>
        <Hook />
      </TransitionSeries.Sequence>
      <TransitionSeries.Transition {...fadeIn} />
      <TransitionSeries.Sequence name="Title" durationInFrames={sceneSeconds.title * fps}>
        <TitleCard />
      </TransitionSeries.Sequence>
      <TransitionSeries.Transition {...slideIn} />
      <TransitionSeries.Sequence name="Sections" durationInFrames={sceneSeconds.sections * fps}>
        <Sections />
      </TransitionSeries.Sequence>
      <TransitionSeries.Transition {...slideIn} />
      <TransitionSeries.Sequence name="Prompt" durationInFrames={sceneSeconds.prompt * fps}>
        <Prompt />
      </TransitionSeries.Sequence>
      <TransitionSeries.Transition {...slideIn} />
      <TransitionSeries.Sequence name="Diff" durationInFrames={sceneSeconds.diff * fps}>
        <Diff />
      </TransitionSeries.Sequence>
      <TransitionSeries.Transition {...slideIn} />
      <TransitionSeries.Sequence name="Review" durationInFrames={sceneSeconds.review * fps}>
        <Review />
      </TransitionSeries.Sequence>
      <TransitionSeries.Transition {...slideIn} />
      <TransitionSeries.Sequence name="Assistant" durationInFrames={sceneSeconds.assistant * fps}>
        <Assistant />
      </TransitionSeries.Sequence>
      <TransitionSeries.Transition {...slideIn} />
      <TransitionSeries.Sequence name="PDF" durationInFrames={sceneSeconds.pdf * fps}>
        <Pdf />
      </TransitionSeries.Sequence>
      <TransitionSeries.Transition {...fadeIn} />
      <TransitionSeries.Sequence name="Devices" durationInFrames={sceneSeconds.devices * fps}>
        <Devices />
      </TransitionSeries.Sequence>
      <TransitionSeries.Transition {...fadeIn} />
      <TransitionSeries.Sequence name="Montage" durationInFrames={sceneSeconds.montage * fps}>
        <Montage />
      </TransitionSeries.Sequence>
      <TransitionSeries.Transition {...fadeIn} />
      <TransitionSeries.Sequence name="End" durationInFrames={sceneSeconds.end * fps}>
        <EndCard />
      </TransitionSeries.Sequence>
    </TransitionSeries>
  );
};
