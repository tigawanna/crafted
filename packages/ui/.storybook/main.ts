import type { StorybookConfig } from "@storybook/react-vite";
import tailwindcss from "@tailwindcss/vite";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";

function packageDir({ name }: { name: string }) {
  return dirname(fileURLToPath(import.meta.resolve(`${name}/package.json`)));
}

const uiSrc = fileURLToPath(new URL("../src", import.meta.url));
const webSrc = fileURLToPath(new URL("../../../apps/web/src", import.meta.url));

const config: StorybookConfig = {
  stories: ["../stories/**/*.stories.@(ts|tsx)"],
  addons: [
    packageDir({ name: "@storybook/addon-docs" }),
    packageDir({ name: "@storybook/addon-a11y" }),
  ],
  framework: {
    name: packageDir({ name: "@storybook/react-vite" }) as "@storybook/react-vite",
    options: {},
  },
  typescript: {
    reactDocgen: false,
  },
  async viteFinal(config) {
    const { mergeConfig } = await import("vite");
    return mergeConfig(config, {
      plugins: [tailwindcss()],
      resolve: {
        alias: {
          "@/components": uiSrc,
          "@/lib/utils": fileURLToPath(new URL("../src/lib/utils.ts", import.meta.url)),
          "@/hooks/use-mobile": fileURLToPath(
            new URL("../src/hooks/use-mobile.ts", import.meta.url),
          ),
          "@/web": webSrc,
          "@": webSrc,
          "@repo/libs": fileURLToPath(new URL("../../libs/src", import.meta.url)),
          "@repo/utils": fileURLToPath(new URL("../../utils/src", import.meta.url)),
        },
      },
    });
  },
};

export default config;
