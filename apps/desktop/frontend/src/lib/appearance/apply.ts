import { contentColor, isDarkColor } from "./color";
import { THEME_DEFAULTS, type AppearanceState, type Theme } from "./constants";

const STYLE_ID = "desktop-appearance";

export function resolveTheme({ state }: { state: AppearanceState }): Theme {
  if (state.mode === "system") return state.systemDark ? "dark" : "light";
  if (state.mode === "custom") {
    return state.background !== null && isDarkColor({ hex: state.background }) ? "dark" : "light";
  }
  return state.mode;
}

/** Light/dark is owned by ThemeProvider; pitch black rides on dark (see styles.css). */
export function providerTheme({ state }: { state: AppearanceState }): "light" | "dark" | "system" {
  if (state.mode === "system") return "system";
  return resolveTheme({ state }) === "light" ? "light" : "dark";
}

/** DaisyUI token overrides for the colours the user has customised. */
function colorDeclarations({ state }: { state: AppearanceState }): string[] {
  const text = state.text ?? THEME_DEFAULTS[resolveTheme({ state })].text;
  const lines: string[] = [];
  if (state.background) {
    const raised = `color-mix(in oklch, ${state.background} 94%, ${text})`;
    lines.push(`--color-base-100: ${state.background};`);
    lines.push(`--color-base-200: ${raised};`, `--color-base-300: ${raised};`);
    // shadcn's muted/secondary map to these; the stock themes hard-code a green tint.
    const surface = `color-mix(in oklch, ${state.background} 90%, ${text})`;
    const subdued = `color-mix(in oklch, ${text} 65%, ${state.background})`;
    lines.push(`--color-neutral: ${surface};`, `--color-neutral-content: ${subdued};`);
    lines.push(`--color-secondary: ${surface};`, `--color-secondary-content: ${text};`);
  }
  if (state.text) lines.push(`--color-base-content: ${state.text};`);
  if (state.primary) {
    lines.push(`--color-primary: ${state.primary};`);
    lines.push(`--color-primary-content: ${contentColor({ hex: state.primary })};`);
  }
  if (state.accent) {
    lines.push(`--color-accent: ${state.accent};`);
    lines.push(`--color-accent-content: ${contentColor({ hex: state.accent })};`);
  }
  return lines;
}

function styleElement(): HTMLStyleElement {
  const existing = document.getElementById(STYLE_ID);
  if (existing instanceof HTMLStyleElement) return existing;
  const element = document.createElement("style");
  element.id = STYLE_ID;
  document.head.append(element);
  return element;
}

/**
 * Writes the desktop app's appearance stylesheet. `:root:root:root` outranks the
 * daisy-theme.css `[data-theme]` blocks and the pitch-black rule in styles.css.
 */
export function applyAppearance({ state }: { state: AppearanceState }): void {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  root.dataset.appearance = resolveTheme({ state }) === "black" ? "black" : "default";
  const declarations = [
    `--ui-scale: ${state.uiScale};`,
    `--text-scale: ${state.textScale};`,
    ...colorDeclarations({ state }),
  ];
  styleElement().textContent = `:root:root:root {\n  ${declarations.join("\n  ")}\n}\n`;
}
