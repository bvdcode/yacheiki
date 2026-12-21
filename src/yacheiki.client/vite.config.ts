import react from "@vitejs/plugin-react";
import { hash } from "node:crypto";
import { readFileSync } from "node:fs";
import { loadEnv } from "vite";
import { defineConfig } from "vitest/config";
import launchSettings from "../Yacheiki.Server/Properties/launchSettings.json" with { type: "json" };
import recalc from "@bvdcode/recalc/package.json" with { type: "json" };

function versioned(file: string) {
  const version = hash("sha256", readFileSync("public" + file)).slice(0, 16);
  return file + "?v=" + version;
}

const config = defineConfig({
  plugins: [
    react(),
    {
      name: "release-version",
      generateBundle() {
        const version = process.env.VITE_APP_VERSION;
        if (version) {
          this.emitFile({
            type: "asset",
            fileName: "version.txt",
            source: version,
          });
        }
      },
    },
    {
      name: "version-opencalc",
      transformIndexHtml() {
        const core = "/opencalc/editor.core.js";
        const ribbon = "/opencalc/ribbon.js";
        return [
          {
            tag: "script",
            attrs: { type: "importmap" },
            children: JSON.stringify({
              imports: {
                [core]: versioned(core),
                [ribbon + "?v=" + recalc.version]: versioned(ribbon),
              },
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
        "/oauth/": upstream,
        "/.well-known/oauth-": upstream,
      },
    },
  };
});
