import type React from "react";
import { interpolate, useCurrentFrame } from "remotion";
import { clamp, colors, ease, fonts } from "../theme";

// Edits as the event log records them: mutation type and collection.
const events = [
  { type: "update", collection: "resumeSummary" },
  { type: "insert", collection: "resumeSkill" },
  { type: "update", collection: "resumeExperienceBullet" },
] as const;

export const QUEUE_AT = 54;
export const SYNC_AT = 132;
const FLY = 34;

/** Queued on the desktop while offline, then carried across to the browser. */
export const SyncEvents: React.FC = () => {
  const frame = useCurrentFrame();
  return (
    <div style={{ position: "absolute", left: 0, top: 0, width: 1920, height: 1080 }}>
      {events.map((event, i) => {
        const appear = interpolate(frame, [QUEUE_AT + i * 14, QUEUE_AT + i * 14 + 14], [0, 1], {
          ...clamp,
          easing: ease.out,
        });
        const fly = interpolate(frame, [SYNC_AT + i * 6, SYNC_AT + i * 6 + FLY], [0, 1], {
          ...clamp,
          easing: ease.inOut,
        });
        const land = interpolate(fly, [0.85, 1], [1, 0], clamp);
        return (
          <div
            key={event.collection}
            style={{
              position: "absolute",
              left: 1100 - fly * 880,
              top: 700 + i * 66 - Math.sin(fly * Math.PI) * 90,
              padding: "12px 20px",
              borderRadius: 12,
              backgroundColor: colors.cardRaised,
              border: `1px solid ${colors.borderStrong}`,
              boxShadow: "0 18px 40px rgb(0 0 0 / 55%)",
              fontFamily: fonts.mono,
              fontSize: 22,
              display: "flex",
              gap: 14,
              opacity: appear * land,
              scale: String(0.9 + appear * 0.1),
            }}
          >
            <span style={{ color: event.type === "insert" ? colors.primary : colors.warning }}>
              {event.type}
            </span>
            <span>{event.collection}</span>
          </div>
        );
      })}
    </div>
  );
};

/** Connection badge over a window: offline while edits queue, synced after. */
export const StatusBadge: React.FC<{
  readonly showAt: number;
  readonly label: string;
  readonly tone: "warning" | "primary";
  readonly hideAt?: number;
}> = ({ showAt, label, tone, hideAt }) => {
  const frame = useCurrentFrame();
  const show = interpolate(frame, [showAt, showAt + 12], [0, 1], { ...clamp, easing: ease.out });
  const hide = hideAt === undefined ? 1 : interpolate(frame, [hideAt, hideAt + 8], [1, 0], clamp);
  const color = tone === "warning" ? colors.warning : colors.primary;
  return (
    <div
      style={{
        position: "absolute",
        top: 64,
        right: 22,
        padding: "8px 16px",
        borderRadius: 999,
        backgroundColor: "rgb(11 15 12 / 92%)",
        border: `1px solid ${color}`,
        color,
        fontSize: 22,
        fontWeight: 600,
        display: "flex",
        alignItems: "center",
        gap: 10,
        opacity: show * hide,
        scale: String(0.8 + show * 0.2),
      }}
    >
      <div style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: color }} />
      {label}
    </div>
  );
};
