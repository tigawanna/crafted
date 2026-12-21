import type React from "react";
import { Background, Caption } from "../components";
import { Ring, ScreenshotZoom, TopScrim } from "../zoom";

// The assistant's built-in skills, as the AI tab lists them (screenshot pixels).
const skills = [
  { x: 427, y: 516, w: 127 }, // /tailor
  { x: 431, y: 478, w: 148 }, // /fit-analysis
  { x: 585, y: 516, w: 158 }, // /cover-letter
  { x: 773, y: 516, w: 290 }, // /answer-questions
];
const first = 58;
const each = 26;

export const Assistant: React.FC = () => (
  <Background>
    <ScreenshotZoom
      src="ai"
      path="/resumes/…?tab=ai"
      focus={{ x: 745, y: 500 }}
      target={{ x: 960, y: 640 }}
      scale={[0.86, 1.32]}
      from={4}
      to={60}
    >
      {skills.map((skill, i) => (
        <Ring
          key={skill.x + skill.y}
          rect={{ x: skill.x, y: skill.y, w: skill.w, h: 31 }}
          showAt={first + i * each}
          hideAt={i === skills.length - 1 ? undefined : first + (i + 1) * each}
        />
      ))}
    </ScreenshotZoom>
    <TopScrim />
    <div style={{ position: "absolute", left: 120, top: 64 }}>
      <Caption
        title="Or skip the round trip."
        sub="The assistant built into CraVfted tailors, checks job fit, and writes cover letters and application answers beside your résumé, with your own OpenRouter key."
        delay={14}
        width={1680}
        size={64}
      />
    </div>
  </Background>
);
