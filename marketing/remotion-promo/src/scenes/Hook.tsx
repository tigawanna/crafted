import type React from "react";
import { spring, useCurrentFrame, useVideoConfig } from "remotion";
import { Background, Caption } from "../components";
import { versionFiles } from "../data";
import { colors, fonts } from "../theme";

const CARD_H = 112;
const GAP = 18;
const start = (i: number) => 6 + i * 18;

const FileCard: React.FC<{
  readonly name: string;
  readonly note: string;
  readonly pdf: boolean;
}> = ({ name, note, pdf }) => (
  <div
    style={{
      width: 640,
      height: CARD_H,
      padding: "0 28px",
      display: "flex",
      alignItems: "center",
      gap: 24,
      borderRadius: 18,
      backgroundColor: colors.card,
      border: `1px solid ${colors.border}`,
      boxShadow: "0 18px 40px rgb(0 0 0 / 35%)",
    }}
  >
    <div
      style={{
        width: 52,
        height: 64,
        borderRadius: 8,
        backgroundColor: pdf ? "#c2410c" : "#2b5797",
        color: "white",
        fontFamily: fonts.mono,
        fontSize: 15,
        fontWeight: 500,
        display: "flex",
        alignItems: "flex-end",
        justifyContent: "center",
        paddingBottom: 8,
      }}
    >
      {pdf ? "PDF" : "DOCX"}
    </div>
    <div>
      <div style={{ fontSize: 30, fontWeight: 500 }}>{name}</div>
      <div style={{ fontSize: 22, color: colors.subtle, marginTop: 4 }}>{note}</div>
    </div>
  </div>
);

export const Hook: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const enter = (i: number) =>
    spring({ frame: frame - start(i), fps, config: { damping: 18, mass: 0.7 } });

  return (
    <Background>
      <div style={{ position: "absolute", left: 120, top: 340 }}>
        <Caption
          title="Which résumé did you send?"
          sub="Every tailored copy in Word or Docs costs an hour of formatting, and nothing records what changed."
          delay={10}
          width={900}
          size={92}
        />
      </div>
      <div
        style={{
          position: "absolute",
          right: 130,
          top: 0,
          bottom: 0,
          width: 640,
          maskImage: "linear-gradient(transparent 0%, black 18%, black 90%, transparent 100%)",
        }}
      >
        {versionFiles.map((file, i) => {
          const later = versionFiles.slice(i + 1).reduce((acc, _, k) => acc + enter(i + 1 + k), 0);
          const p = enter(i);
          return (
            <div
              key={file.name}
              style={{
                position: "absolute",
                top: 780 - later * (CARD_H + GAP),
                opacity: p,
                translate: `0 ${(1 - p) * 110}px`,
                rotate: `${(1 - p) * (i % 2 === 0 ? -4 : 4)}deg`,
              }}
            >
              <FileCard name={file.name} note={file.note} pdf={file.name.endsWith(".pdf")} />
            </div>
          );
        })}
      </div>
    </Background>
  );
};
