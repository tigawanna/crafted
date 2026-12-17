/** WCAG contrast, so a custom theme the model makes stays readable. */

function channel({ value }: { value: number }) {
  const scaled = value / 255;
  return scaled <= 0.03928 ? scaled / 12.92 : ((scaled + 0.055) / 1.055) ** 2.4;
}

function luminance({ hex }: { hex: string }) {
  const value = Number.parseInt(hex.slice(1), 16);
  const red = channel({ value: (value >> 16) & 255 });
  const green = channel({ value: (value >> 8) & 255 });
  const blue = channel({ value: value & 255 });
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

/** 1 (none) to 21 (black on white), rounded to one decimal. */
export function contrastRatio({ a, b }: { a: string; b: string }) {
  const first = luminance({ hex: a });
  const second = luminance({ hex: b });
  const light = Math.max(first, second);
  const dark = Math.min(first, second);
  return Math.round(((light + 0.05) / (dark + 0.05)) * 10) / 10;
}

const TEXT_MIN = 4.5;
const UI_MIN = 3;

export function themeContrast({
  background,
  text,
  primary,
}: {
  background: string;
  text: string;
  primary: string;
}) {
  const textOnBackground = contrastRatio({ a: text, b: background });
  const primaryOnBackground = contrastRatio({ a: primary, b: background });
  const warnings: string[] = [];
  if (textOnBackground < TEXT_MIN) {
    warnings.push(
      `Text on the background is ${textOnBackground}:1, below ${TEXT_MIN}:1; make one lighter or darker.`,
    );
  }
  if (primaryOnBackground < UI_MIN) {
    warnings.push(
      `Buttons and links on the background are ${primaryOnBackground}:1, below ${UI_MIN}:1.`,
    );
  }
  return { contrast: { textOnBackground, primaryOnBackground }, warnings };
}
