const HEX_COLOR = /^#[0-9a-fA-F]{3}(?:[0-9a-fA-F]{3})?$/;

/** Validates a colour and returns it lower-cased, or null. */
export function normalizeColor({ raw }: { raw: string | null | undefined }): string | null {
  return typeof raw === "string" && HEX_COLOR.test(raw) ? raw.toLowerCase() : null;
}

function expand({ hex }: { hex: string }): string {
  return hex.length === 4 ? `#${hex[1]}${hex[1]}${hex[2]}${hex[2]}${hex[3]}${hex[3]}` : hex;
}

/** WCAG relative luminance. */
export function relativeLuminance({ hex }: { hex: string }): number {
  const full = expand({ hex });
  const channel = (offset: number) => {
    const value = Number.parseInt(full.slice(offset, offset + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
}

/** Readable text colour on top of a fill. */
export function contentColor({ hex }: { hex: string }): string {
  return relativeLuminance({ hex }) > 0.179 ? "#000000" : "#ffffff";
}

export function isDarkColor({ hex }: { hex: string }): boolean {
  return relativeLuminance({ hex }) < 0.179;
}

export function themesDiffer({ a, b }: { a: Record<string, string>; b: Record<string, string> }) {
  return Object.keys(a).some((key) => a[key]?.toLowerCase() !== b[key]?.toLowerCase());
}
