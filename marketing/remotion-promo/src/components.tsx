import type React from "react";
import { Img, interpolate, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { clamp, colors, ease, fonts } from "./theme";

export const Background: React.FC<{ readonly children: React.ReactNode }> = ({ children }) => (
  <div
    style={{
      position: "absolute",
      inset: 0,
      backgroundColor: colors.backgroundDeep,
      backgroundImage:
        "radial-gradient(1200px 700px at 78% 18%, rgb(86 188 125 / 9%), transparent 70%)",
      fontFamily: fonts.sans,
      color: colors.foreground,
      overflow: "hidden",
    }}
  >
    <div
      style={{
        position: "absolute",
        inset: 0,
        backgroundImage:
          "linear-gradient(rgb(255 255 255 / 3%) 1px, transparent 1px), linear-gradient(90deg, rgb(255 255 255 / 3%) 1px, transparent 1px)",
        backgroundSize: "64px 64px",
        maskImage: "radial-gradient(ellipse at center, black 30%, transparent 80%)",
      }}
    />
    {children}
  </div>
);

export const LogoMark: React.FC<{ readonly size: number }> = ({ size }) => (
  <Img src={staticFile("logo.svg")} style={{ width: size, height: size, flexShrink: 0 }} />
);

/** Headline plus optional supporting line, revealed word by word. */
export const Caption: React.FC<{
  readonly title: string;
  readonly sub?: string;
  readonly delay?: number;
  readonly align?: "left" | "center";
  readonly width?: number;
  readonly size?: number;
}> = ({ title, sub, delay = 0, align = "left", width = 900, size = 76 }) => {
  const frame = useCurrentFrame();
  const words = title.split(" ");
  const subStart = delay + words.length * 2 + 10;
  return (
    <div style={{ width, textAlign: align }}>
      <div
        style={{
          fontFamily: fonts.serif,
          fontSize: size,
          fontWeight: 400,
          lineHeight: 1.08,
          letterSpacing: "-0.01em",
        }}
      >
        {words.map((word, i) => {
          const p = interpolate(frame, [delay + i * 2, delay + i * 2 + 16], [0, 1], {
            ...clamp,
            easing: ease.out,
          });
          return (
            <span
              key={`${word}-${i}`}
              style={{
                display: "inline-block",
                opacity: p,
                translate: `0 ${(1 - p) * 28}px`,
                filter: `blur(${(1 - p) * 8}px)`,
                marginRight: "0.24em",
              }}
            >
              {word}
            </span>
          );
        })}
      </div>
      {sub ? (
        <div
          style={{
            marginTop: 26,
            fontSize: 36,
            lineHeight: 1.35,
            color: colors.muted,
            opacity: interpolate(frame, [subStart, subStart + 18], [0, 1], clamp),
            translate: `0 ${interpolate(frame, [subStart, subStart + 18], [16, 0], { ...clamp, easing: ease.out })}px`,
          }}
        >
          {sub}
        </div>
      ) : null}
    </div>
  );
};

/** A dark browser window holding a real screenshot of the app. */
export const BrowserFrame: React.FC<{
  readonly src: string;
  readonly width: number;
  /** Address-bar path; leave it out for the desktop app's window. */
  readonly path?: string;
  readonly style?: React.CSSProperties;
  readonly children?: React.ReactNode;
}> = ({ src, width, path, style, children }) => {
  const height = (width * 900) / 1440;
  return (
    <div
      style={{
        width,
        borderRadius: 18,
        overflow: "hidden",
        border: `1px solid ${colors.borderStrong}`,
        backgroundColor: colors.card,
        boxShadow: "0 40px 120px rgb(0 0 0 / 55%), 0 0 0 1px rgb(0 0 0 / 40%)",
        ...style,
      }}
    >
      <div
        style={{
          height: 44,
          display: "flex",
          alignItems: "center",
          gap: 9,
          padding: "0 18px",
          borderBottom: `1px solid ${colors.border}`,
          backgroundColor: "#141915",
        }}
      >
        {["#ef5f57", "#f6bd2f", "#5fc759"].map((c) => (
          <div key={c} style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: c }} />
        ))}
        <div
          style={{
            marginLeft: 18,
            flex: 1,
            maxWidth: 520,
            height: 26,
            borderRadius: 7,
            backgroundColor: colors.cardRaised,
            color: colors.muted,
            fontFamily: fonts.mono,
            fontSize: 14,
            display: "flex",
            alignItems: "center",
            padding: "0 12px",
          }}
        >
          {path === undefined ? "CraVfted · desktop app" : `localhost:3040${path}`}
        </div>
      </div>
      <div style={{ position: "relative", width, height }}>
        <Img src={staticFile(`screens/${src}.png`)} style={{ width, height, display: "block" }} />
        {children}
      </div>
    </div>
  );
};

export const SampleNote: React.FC = () => {
  const { width } = useVideoConfig();
  return (
    <div
      style={{
        position: "absolute",
        right: width * 0.045,
        bottom: 44,
        fontSize: 20,
        color: colors.subtle,
        fontFamily: fonts.mono,
      }}
    >
      Sample résumé · fictional person
    </div>
  );
};
