import type React from "react";
import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { Background, Caption } from "../../components";
import { clamp, colors, ease, fonts } from "../../theme";
import { libraryRows } from "../data";
import { DbFile } from "../parts";

const ROW_H = 84;
const ROW_GAP = 16;
const LIST = { x: 120, y: 400 };
const DB = { x: 1420, y: 400 };
const FLY_FROM = 78;

/** Library rows drop into the local SQLite file. */
export const Hook: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return (
    <Background>
      <div style={{ position: "absolute", left: 120, top: 100 }}>
        <Caption
          title="Your whole library, in one file on your machine."
          sub="CraVfted for desktop keeps it in SQLite and works with no network."
          delay={4}
          width={1300}
          size={72}
        />
      </div>
      {libraryRows.map((row, i) => {
        const enter = spring({ frame: frame - (14 + i * 6), fps, config: { damping: 16 } });
        const fly = interpolate(frame, [FLY_FROM + i * 5, FLY_FROM + i * 5 + 26], [0, 1], {
          ...clamp,
          easing: ease.in,
        });
        const top = LIST.y + i * (ROW_H + ROW_GAP);
        const target = { x: DB.x + 40, y: DB.y + 120 };
        return (
          <div
            key={row.text}
            style={{
              position: "absolute",
              left: LIST.x + (target.x - LIST.x) * fly,
              top: top + (target.y - top) * fly,
              height: ROW_H,
              padding: "0 28px",
              display: "flex",
              alignItems: "center",
              gap: 22,
              borderRadius: 14,
              backgroundColor: colors.card,
              border: `1px solid ${colors.borderStrong}`,
              boxShadow: "0 18px 40px rgb(0 0 0 / 40%)",
              opacity: enter * (1 - interpolate(fly, [0.75, 1], [0, 1], clamp)),
              translate: `${(1 - enter) * -60}px 0`,
              scale: String(1 - fly * 0.6),
              transformOrigin: "left center",
            }}
          >
            <span style={{ fontFamily: fonts.mono, fontSize: 22, color: colors.primary }}>
              {row.collection}
            </span>
            <span style={{ fontSize: 30 }}>{row.text}</span>
          </div>
        );
      })}
      <div
        style={{
          position: "absolute",
          left: DB.x,
          top: DB.y,
          opacity: interpolate(frame, [20, 36], [0, 1], clamp),
        }}
      >
        <DbFile glowAt={FLY_FROM + 20} />
      </div>
    </Background>
  );
};
