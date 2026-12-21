import type React from "react";
import { interpolate, useCurrentFrame } from "remotion";
import { Background, Caption } from "../../components";
import { clamp, colors, ease, fonts } from "../../theme";
import { agentCalls } from "../data";

const COMMAND_AT = 40;
const firstCall = 70;
const callGap = 52;

const CallCard: React.FC<{
  readonly call: (typeof agentCalls)[number];
  readonly at: number;
}> = ({ call, at }) => {
  const frame = useCurrentFrame();
  const enter = interpolate(frame, [at, at + 16], [0, 1], { ...clamp, easing: ease.out });
  const reply = interpolate(frame, [at + 22, at + 36], [0, 1], { ...clamp, easing: ease.out });
  return (
    <div
      style={{
        width: 1680,
        minHeight: 150,
        padding: "24px 34px",
        display: "flex",
        gap: 40,
        borderRadius: 18,
        backgroundColor: colors.card,
        border: `1px solid ${colors.borderStrong}`,
        boxShadow: "0 18px 40px rgb(0 0 0 / 40%)",
        opacity: enter,
        translate: `0 ${(1 - enter) * 30}px`,
      }}
    >
      <div style={{ width: 760, fontFamily: fonts.mono }}>
        <div style={{ fontSize: 32, color: colors.primary, fontWeight: 500 }}>{call.tool}</div>
        {call.args.map((arg) => (
          <div key={arg} style={{ fontSize: 22, color: colors.muted, marginTop: 8 }}>
            {arg}
          </div>
        ))}
      </div>
      <div style={{ flex: 1, opacity: reply, translate: `${(1 - reply) * -20}px 0` }}>
        <div style={{ fontSize: 22, color: colors.subtle, fontFamily: fonts.mono }}>
          ← the app answered
        </div>
        {call.result.map((line) => (
          <div key={line} style={{ fontSize: 26, marginTop: 8 }}>
            {line}
          </div>
        ))}
      </div>
    </div>
  );
};

/** Three real MCP calls against the running app, with what it returned. */
export const Agent: React.FC = () => {
  const frame = useCurrentFrame();
  const command = interpolate(frame, [COMMAND_AT, COMMAND_AT + 14], [0, 1], clamp);
  return (
    <Background>
      <div style={{ position: "absolute", left: 120, top: 64 }}>
        <Caption
          title="Your agent can work on the library too."
          sub="Over the app's MCP server. Reads are open; every write is checked against the app's own schemas."
          delay={4}
          width={1680}
          size={64}
        />
      </div>
      <div
        style={{
          position: "absolute",
          left: 120,
          top: 330,
          fontFamily: fonts.mono,
          fontSize: 26,
          color: colors.muted,
          opacity: command,
        }}
      >
        <span style={{ color: colors.subtle }}>$ </span>
        claude mcp add cravfted -- cravfted mcp
      </div>
      <div
        style={{
          position: "absolute",
          left: 120,
          top: 400,
          display: "flex",
          flexDirection: "column",
          gap: 22,
        }}
      >
        {agentCalls.map((call, i) => (
          <CallCard key={call.tool} call={call} at={firstCall + i * callGap} />
        ))}
      </div>
    </Background>
  );
};
