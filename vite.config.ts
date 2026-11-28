import type { Server } from "node:http";
import { join } from "node:path";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { loadEnv, type Plugin } from "vite";
import { defineConfig } from "vitest/config";
import { azureHandler } from "./server/azure.js";
import { createLedger, ledgerHandler } from "./server/ledger.js";
import { attachLive } from "./server/live.js";

// Serves the same /api/* routes in dev as server.js; server-only env vars never reach the browser bundle.
const api = (env: Record<string, string>): Plugin => ({
  name: "gawah-api",
  configureServer: (server) => {
    server.middlewares.use(ledgerHandler(createLedger(env.DATA_DIR || join(process.cwd(), "data"))));
    server.middlewares.use(azureHandler(env));
    if (server.httpServer) attachLive(server.httpServer as Server, env);
  },
});

export default defineConfig(({ mode }) => ({
  base: "./",
  plugins: [react(), tailwindcss(), api(loadEnv(mode, process.cwd(), ""))],
  server: { watch: { ignored: ["**/data/**"] } },
  // Pre-bundle the lazily imported PDF libraries so the first export doesn't trigger a dev reload.
  optimizeDeps: { include: ["jspdf", "html2canvas"] },
}));
