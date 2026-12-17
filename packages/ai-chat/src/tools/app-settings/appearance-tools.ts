/** `set_appearance` and `edit_custom_theme`, run against the host's appearance store. */
import type {
  EditCustomThemeToolInput,
  EditCustomThemeToolOutput,
  SetAppearanceToolInput,
  SetAppearanceToolOutput,
} from "@repo/isomorphic/agentic/tool-schemas/settings/index";
import { themeContrast } from "./insights/contrast.ts";
import type { AppearanceHost, ThemeColorsInput } from "./provider.ts";

export function setAppearance({
  host,
  input,
}: {
  host: AppearanceHost;
  input: SetAppearanceToolInput;
}): SetAppearanceToolOutput {
  if (input.themeId && !host.themes().some((theme) => theme.id === input.themeId)) {
    throw new Error(
      `No saved theme has id ${input.themeId}. Read the ids with get_app_status (appearance).`,
    );
  }
  const previous = host.get();
  host.set(input);
  return { previous, current: host.get() };
}

function missingTheme({ id }: { id: string }): never {
  throw new Error(`No saved theme has id ${id}. Read the ids with get_app_status (appearance).`);
}

export function editCustomTheme({
  host,
  input,
}: {
  host: AppearanceHost;
  input: EditCustomThemeToolInput;
}): EditCustomThemeToolOutput {
  if (input.action === "delete") {
    const id = input.id ?? missingTheme({ id: "(none)" });
    const removed = host.remove({ id }) ?? missingTheme({ id });
    return { action: "delete", theme: removed, applied: false, warnings: [] };
  }

  const existing =
    input.action === "update"
      ? (host.themes().find((theme) => theme.id === input.id) ??
        missingTheme({ id: input.id ?? "(none)" }))
      : undefined;
  const accent = input.accent ?? existing?.accent ?? "";
  const colors: ThemeColorsInput = {
    name: input.name ?? existing?.name ?? "",
    background: input.background ?? existing?.background ?? "",
    text: input.text ?? existing?.text ?? "",
    accent,
    primary: input.primary ?? existing?.primary ?? accent,
  };
  const theme = existing ? host.update({ id: existing.id, theme: colors }) : host.create(colors);
  if (!theme) throw new Error("The theme was not saved: check the name and the hex colours.");

  const apply = input.apply ?? true;
  if (apply) host.set({ themeId: theme.id });
  return { action: input.action, theme, applied: apply, ...themeContrast(theme) };
}
