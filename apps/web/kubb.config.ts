import { pluginFetch } from "@kubb/plugin-fetch";
import { pluginTs } from "@kubb/plugin-ts";
import { defineConfig } from "kubb/config";

// Kubb consumes the API description kept beside the Go server. Firebase client
// auth is implemented separately in `services/auth/firebase`.
const include = [
  "auth",
  "public-resumes",
  "credits",
  "waitlist",
  "admin",
  "sync",
].map((tag) => ({
  type: "tag" as const,
  pattern: `^${tag}$`,
}));

export default defineConfig({
  name: "nest-api",
  input: "../sync/api/openapi.yaml",
  output: {
    path: "./src/services/nest/generated",
    clean: true,
    format: "oxfmt",
  },
  diagnostics: { ignore: ["KUBB_DEPRECATED"] },
  plugins: [
    pluginTs({
      output: { path: "models", barrel: { type: "named" } },
      include,
    }),
    pluginFetch({
      output: { path: "clients", barrel: { type: "named" } },
      group: { type: "tag" },
      include,
      returnType: "data",
    }),
  ],
});
