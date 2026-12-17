import react from "@vitejs/plugin-react";
import { hash } from "node:crypto";
import { readFileSync } from "node:fs";
import { loadEnv } from "vite";
import { defineConfig } from "vitest/config";
import launchSettings from "../Yacheiki.Server/Properties/launchSettings.json" with { type: "json" };

const config = defineConfig({
  plugins: [
    react(),
    {
      name: "version-opencalc-core",
      transformIndexHtml() {
        const core = "/opencalc/editor.core.js";
        const version = hash("sha256", readFileSync("public" + core)).slice(
          0,
          16,
        );
        return [
          {
            tag: "script",
            attrs: { type: "importmap" },
            children: JSON.stringify({
              imports: { [core]: core + "?v=" + version },
            }),
            injectTo: "head-prepend",
          },
        ];
      },
    },
  ],
  test: {
    environment: "jsdom",
  },
});

export default defineConfig(({ mode }) => {
  const { YACHEIKI_DEV_API_URL } = loadEnv(
    mode,
    process.cwd(),
    "YACHEIKI_DEV_",
  );
  const target =
    YACHEIKI_DEV_API_URL || launchSettings.profiles.http.applicationUrl;
  const upstream = { target, changeOrigin: Boolean(YACHEIKI_DEV_API_URL) };

  return {
    ...config,
    build: {
      rolldownOptions: {
        output: {
          codeSplitting: {
            groups: [
              {
                name: "react",
                test: /node_modules\/(react|react-dom|scheduler)\//,
                priority: 2,
              },
              { name: "mui", test: /node_modules\/@(mui|emotion)\// },
            ],
          },
        },
      },
    },
    server: {
      proxy: {
        "/api": { ...upstream, ws: true },
        "/health": upstream,
      },
    },
  };
});
