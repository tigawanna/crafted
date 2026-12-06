import type { Preview } from "@storybook/react-vite";
import "../src/styles.css";
import { TooltipProvider } from "../src/ui/tooltip";

const preview: Preview = {
  parameters: {
    layout: "centered",
    controls: { matchers: { color: /(background|color)$/i, date: /Date$/i } },
    a11y: { test: "todo" },
  },
  globalTypes: {
    theme: {
      description: "DaisyUI theme",
      toolbar: {
        title: "Theme",
        items: [
          { value: "light", title: "Light", icon: "sun" },
          { value: "dark", title: "Dark", icon: "moon" },
        ],
        dynamicTitle: true,
      },
    },
  },
  initialGlobals: {
    theme: "light",
  },
  decorators: [
    (Story, context) => {
      const theme = context.globals.theme === "dark" ? "dark" : "light";
      document.documentElement.setAttribute("data-theme", theme);
      document.documentElement.classList.toggle("dark", theme === "dark");
      return (
        <TooltipProvider>
          <div className="bg-background text-foreground min-h-40 min-w-40 p-4">
            <Story />
          </div>
        </TooltipProvider>
      );
    },
  ],
};

export default preview;
