import type React from "react";
import { interpolate, useCurrentFrame } from "remotion";
import { Background, BrowserFrame, Caption, SampleNote } from "../components";
import { clamp, ease } from "../theme";
import { QUEUE_AT, StatusBadge, SYNC_AT, SyncEvents } from "./SyncEvents";

const WIDTH = 880;

const Window: React.FC<{
  readonly side: "left" | "right";
  readonly delay: number;
  readonly children: React.ReactNode;
}> = ({ side, delay, children }) => {
  const frame = useCurrentFrame();
  const p = interpolate(frame, [delay, delay + 26], [0, 1], { ...clamp, easing: ease.out });
  const dir = side === "left" ? -1 : 1;
  return (
    <div
      style={{
        position: "absolute",
        top: 360,
        left: side === "left" ? 60 : 980,
        opacity: p,
        translate: `${dir * (1 - p) * 120}px 0`,
        rotate: `y ${-dir * 9}deg`,
      }}
    >
      {children}
    </div>
  );
};

export const Devices: React.FC = () => (
  <Background>
    <div style={{ position: "absolute", inset: 0, perspective: 2600 }}>
      <Window side="left" delay={4}>
        <BrowserFrame src="resumes" path="/resumes" width={WIDTH}>
          <StatusBadge showAt={SYNC_AT + 40} label="3 changes synced" tone="primary" />
        </BrowserFrame>
      </Window>
      <Window side="right" delay={12}>
        <BrowserFrame src="desktop-prompt" width={WIDTH}>
          <StatusBadge showAt={QUEUE_AT - 10} hideAt={SYNC_AT - 6} label="Offline" tone="warning" />
          <StatusBadge showAt={SYNC_AT} label="Back online" tone="primary" />
        </BrowserFrame>
      </Window>
    </div>
    <SyncEvents />
    <div style={{ position: "absolute", left: 120, top: 64 }}>
      <Caption
        title="In the browser or the desktop app. Online or not."
        sub="Every edit is saved on your device first, so a dropped connection never stops you. Turn on Managed sync and your library follows you to every device."
        delay={10}
        width={1680}
        size={64}
      />
    </div>
    <SampleNote />
  </Background>
);
