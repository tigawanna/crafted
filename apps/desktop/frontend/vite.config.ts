import tailwindcss from "@tailwindcss/vite";
import { tanstackRouter } from "@tanstack/router-plugin/vite";
import react from "@vitejs/plugin-react";
import wails from "@wailsio/runtime/plugins/vite";
import { fileURLToPath, URL } from "url";
import { defineConfig } from "vite-plus";

export default defineConfig({
  define: {
    __SITE_URL__: JSON.stringify("https://crafted.tigawanna.vip"),
  },
  resolve: {
    alias: {
      "@/components": fileURLToPath(new URL("../../../packages/ui/src", import.meta.url)),
      "@/lib/utils": fileURLToPath(
        new URL("../../../packages/ui/src/lib/utils.ts", import.meta.url),
      ),
      "@/hooks/use-mobile": fileURLToPath(
        new URL("../../../packages/ui/src/hooks/use-mobile.ts", import.meta.url),
      ),
      "@/web": fileURLToPath(new URL("../../../apps/web/src", import.meta.url)),
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  plugins: [
    tanstackRouter({
      target: "react",
      autoCodeSplitting: true,
    }),
    tailwindcss(),
    react(),
    wails("./bindings"),
  ],
  server: {
    host: "127.0.0.1",
    port: Number(process.env.WAILS_VITE_PORT) || 9245,
    strictPort: true,
    allowedHosts: ["wails.localhost"],
  },
});
