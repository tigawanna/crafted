import { z } from "zod";

export const BUILT_IN_THEME_MODES = ["light", "dark", "black", "system"] as const;
export const SCALE_RANGE = { min: 0.8, max: 1.5 } as const;

const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/, "Use a six-digit hex colour like #2f6f4f.");

const scale = z.number().min(SCALE_RANGE.min).max(SCALE_RANGE.max);

export const setAppearanceToolInputSchema = z
  .object({
    mode: z
      .enum(BUILT_IN_THEME_MODES)
      .optional()
      .describe('A built-in theme. "black" is pitch black; "system" follows the device.'),
    themeId: z
      .string()
      .min(1)
      .max(80)
      .optional()
      .describe("Wear a saved custom theme instead: an id from get_app_status (appearance)."),
    uiScale: scale.optional().describe("Scales the whole interface, 0.8–1.5. 1 is normal."),
    textScale: scale.optional().describe("Scales text only, 0.8–1.5. 1 is normal."),
  })
  .refine((input) => Object.values(input).some((value) => value !== undefined), {
    message: "Pass at least one of mode, themeId, uiScale or textScale.",
  })
  .refine((input) => !(input.mode && input.themeId), {
    message: "Pass mode or themeId, not both.",
    path: ["themeId"],
  });

export const appearanceSnapshotSchema = z.object({
  mode: z.enum([...BUILT_IN_THEME_MODES, "custom"]),
  themeId: z.string().nullable(),
  themeName: z.string().nullable(),
  uiScale: z.number(),
  textScale: z.number(),
});

export const setAppearanceToolOutputSchema = z.object({
  /** Pass these values back to undo. */
  previous: appearanceSnapshotSchema,
  current: appearanceSnapshotSchema,
});

export const customThemeSchema = z.object({
  id: z.string(),
  name: z.string(),
  background: z.string(),
  text: z.string(),
  primary: z.string(),
  accent: z.string(),
});

export const editCustomThemeToolInputSchema = z
  .object({
    action: z
      .enum(["create", "update", "delete"])
      .describe("create needs name, background, text and accent; update and delete need id."),
    id: z.string().min(1).max(80).optional().describe("The saved theme's id (update, delete)."),
    name: z
      .string()
      .trim()
      .min(1)
      .max(40)
      .optional()
      .describe("Shown in Settings → Appearance (create, or rename)."),
    background: hex.optional().describe("Page background."),
    text: hex.optional().describe("Body text; needs 4.5:1 contrast on the background."),
    primary: hex.optional().describe("Buttons and links. Default: the accent."),
    accent: hex.optional().describe("Highlights and badges."),
    apply: z
      .boolean()
      .optional()
      .describe("Wear the theme right away (create, update). Default true."),
  })
  .superRefine((input, ctx) => {
    const missing = (field: string) =>
      ctx.addIssue({ code: "custom", message: `${input.action} needs ${field}.`, path: [field] });
    if (input.action === "create") {
      for (const field of ["name", "background", "text", "accent"] as const) {
        if (input[field] === undefined) missing(field);
      }
    } else if (input.id === undefined) missing("id");
  });

export const editCustomThemeToolOutputSchema = z.object({
  action: z.enum(["create", "update", "delete"]),
  /** For delete: the removed theme, so it can be created again. */
  theme: customThemeSchema,
  applied: z.boolean(),
  contrast: z.object({ textOnBackground: z.number(), primaryOnBackground: z.number() }).optional(),
  /** Readability problems to fix before showing the user. */
  warnings: z.array(z.string()),
});

export type SetAppearanceToolInput = z.infer<typeof setAppearanceToolInputSchema>;
export type SetAppearanceToolOutput = z.infer<typeof setAppearanceToolOutputSchema>;
export type AppearanceSnapshot = z.infer<typeof appearanceSnapshotSchema>;
export type CustomThemeRecord = z.infer<typeof customThemeSchema>;
export type EditCustomThemeToolInput = z.infer<typeof editCustomThemeToolInputSchema>;
export type EditCustomThemeToolOutput = z.infer<typeof editCustomThemeToolOutputSchema>;
