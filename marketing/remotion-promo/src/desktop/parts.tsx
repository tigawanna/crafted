import type React from "react";
import { interpolate, useCurrentFrame } from "remotion";
import { clamp, colors, ease, fonts } from "../theme";

/** A keyboard key that dips when pressed at `pressAt`. */
export const KeyCap: React.FC<{ readonly label: string; readonly pressAt: number }> = ({
  label,
  pressAt,
}) => {
  const frame = useCurrentFrame();
  const press = interpolate(frame, [pressAt, pressAt + 4, pressAt + 14], [0, 1, 0], clamp);
  return (
    <div
      style={{
        minWidth: 150,
        height: 150,
        padding: "0 36px",
        borderRadius: 26,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        fontFamily: fonts.sans,
        fontSize: 64,
        fontWeight: 600,
        color: colors.foreground,
        backgroundColor: colors.cardRaised,
        border: `2px solid ${press > 0.2 ? colors.primary : colors.borderStrong}`,
        boxShadow: `0 ${14 - press * 10}px 0 #0a0d0b, 0 30px 60px rgb(0 0 0 / 50%)`,
        translate: `0 ${press * 10}px`,
      }}
    >
      {label}
    </div>
  );
};

/** The SQLite file the library lives in, drawn as a database cylinder. */
export const DbFile: React.FC<{ readonly glowAt: number }> = ({ glowAt }) => {
  const frame = useCurrentFrame();
  const glow = interpolate(frame, [glowAt, glowAt + 30], [0, 1], { ...clamp, easing: ease.out });
  const rim = `2px solid ${colors.primary}`;
  return (
    <div style={{ width: 340, display: "flex", flexDirection: "column", alignItems: "center" }}>
      <div
        style={{
          position: "relative",
          width: 300,
          height: 340,
          filter: `drop-shadow(0 0 ${glow * 60}px rgb(86 188 125 / ${glow * 0.45}))`,
        }}
      >
        <div
          style={{
            position: "absolute",
            top: 40,
            width: 300,
            height: 260,
            backgroundColor: colors.card,
            borderLeft: rim,
            borderRight: rim,
          }}
        />
        {[0, 100, 200, 260].map((top) => (
          <div
            key={top}
            style={{
              position: "absolute",
              top: top === 0 ? 0 : top,
              width: 300,
              height: 80,
              borderRadius: "50%",
              border: rim,
              backgroundColor: top === 0 || top === 260 ? colors.cardRaised : "transparent",
              clipPath: top === 0 || top === 260 ? undefined : "inset(50% 0 0 0)",
            }}
          />
        ))}
      </div>
      <div style={{ marginTop: 26, fontFamily: fonts.mono, fontSize: 34 }}>local.db</div>
      <div style={{ marginTop: 6, fontSize: 24, color: colors.subtle }}>
        SQLite · on this computer
      </div>
    </div>
  );
};
