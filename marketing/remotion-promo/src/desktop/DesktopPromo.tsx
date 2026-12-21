import { linearTiming, springTiming, TransitionSeries } from "@remotion/transitions";
import { fade } from "@remotion/transitions/fade";
import { slide } from "@remotion/transitions/slide";
import type React from "react";
import { useVideoConfig } from "remotion";
import { Agent } from "./scenes/Agent";
import { Embeddings } from "./scenes/Embeddings";
import { EndCard } from "./scenes/EndCard";
import { Hook } from "./scenes/Hook";
import { Montage } from "./scenes/Montage";
import { Outbox } from "./scenes/Outbox";
import { Palette } from "./scenes/Palette";
import { Result } from "./scenes/Result";
import { Title } from "./scenes/Title";

const T = 16;
const slideIn = {
  presentation: slide({ direction: "from-right" }),
  timing: springTiming({ config: { damping: 200 }, durationInFrames: T }),
};
const fadeIn = { presentation: fade(), timing: linearTiming({ durationInFrames: T }) };

// Scene order, lengths in seconds, and the transition into each scene.
const scenes = [
  { name: "Hook", seconds: 5, Scene: Hook, into: null },
  { name: "Title", seconds: 3, Scene: Title, into: fadeIn },
  { name: "Palette", seconds: 8, Scene: Palette, into: fadeIn },
  { name: "Embeddings", seconds: 7, Scene: Embeddings, into: slideIn },
  { name: "Agent", seconds: 10, Scene: Agent, into: slideIn },
  { name: "Result", seconds: 7, Scene: Result, into: slideIn },
  { name: "Outbox", seconds: 6, Scene: Outbox, into: slideIn },
  { name: "Montage", seconds: 8, Scene: Montage, into: slideIn },
  { name: "EndCard", seconds: 5, Scene: EndCard, into: fadeIn },
] as const;

/** Each transition overlaps its two scenes, so they shorten the total. */
export const desktopPromoFrames = ({ fps }: { fps: number }) =>
  scenes.reduce((sum, scene) => sum + scene.seconds * fps - (scene.into ? T : 0), 0);

export const DesktopPromo: React.FC = () => {
  const { fps } = useVideoConfig();
  return (
    <TransitionSeries>
      {scenes.flatMap(({ name, seconds, Scene, into }) => [
        ...(into ? [<TransitionSeries.Transition key={`${name}-in`} {...into} />] : []),
        <TransitionSeries.Sequence key={name} name={name} durationInFrames={seconds * fps}>
          <Scene />
        </TransitionSeries.Sequence>,
      ])}
    </TransitionSeries>
  );
};
