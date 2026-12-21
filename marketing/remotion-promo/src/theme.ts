import { loadFont as loadDmMono } from "@remotion/google-fonts/DMMono";
import { loadFont as loadDmSans } from "@remotion/google-fonts/DMSans";
import { loadFont as loadDmSerif } from "@remotion/google-fonts/DMSerifDisplay";
import { Easing } from "remotion";

const dmSans = loadDmSans("normal", { weights: ["400", "500", "600", "700"], subsets: ["latin"] });
const dmSerif = loadDmSerif("normal", { weights: ["400"], subsets: ["latin"] });
const dmMono = loadDmMono("normal", { weights: ["400", "500"], subsets: ["latin"] });

// The app uses DM Sans and DM Serif Display (packages/ui/src/styles/tokens.css).
export const fonts = {
  sans: dmSans.fontFamily,
  serif: dmSerif.fontFamily,
  mono: dmMono.fontFamily,
};

// Dark DaisyUI theme from packages/ui/src/styles/daisy-theme.css.
export const colors = {
  background: "#121613",
  backgroundDeep: "#0e120f",
  card: "#171c18",
  cardRaised: "#1e251f",
  foreground: "#e8ede9",
  muted: "#b6c2ba",
  subtle: "#7d8a81",
  border: "rgb(232 237 233 / 10%)",
  borderStrong: "rgb(232 237 233 / 18%)",
  primary: "#56bc7d",
  primaryDeep: "#267d42",
  primarySoft: "rgb(86 188 125 / 16%)",
  primaryForeground: "#0b0f0d",
  warning: "#fb923c",
  warningSoft: "rgb(251 146 60 / 16%)",
  destructive: "#f04438",
  destructiveSoft: "rgb(240 68 56 / 16%)",
  paper: "#fbfbf9",
  ink: "#1b1d1a",
};

export const ease = {
  out: Easing.bezier(0.16, 1, 0.3, 1),
  inOut: Easing.bezier(0.65, 0, 0.35, 1),
  in: Easing.bezier(0.7, 0, 0.84, 0),
};

export const clamp = {
  extrapolateLeft: "clamp",
  extrapolateRight: "clamp",
} as const;
