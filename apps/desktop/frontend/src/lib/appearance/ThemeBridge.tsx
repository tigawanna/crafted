import { useThemeContext } from "@repo/libs/tanstack/router/theme-provider";
import { useEffect } from "react";
import { providerTheme } from "./apply";
import { useAppearance } from "./store";

/** Keeps the shared ThemeProvider (data-theme, .dark, Sonner) in step with the appearance store. */
export function ThemeBridge() {
  const appearance = useAppearance();
  const { theme, setTheme } = useThemeContext();
  const wanted = providerTheme({ state: appearance });

  useEffect(() => {
    if (theme !== wanted) setTheme(wanted);
  }, [theme, wanted, setTheme]);

  return null;
}
