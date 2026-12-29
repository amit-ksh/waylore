import { readdirSync } from "node:fs";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";

/** Lists every file the app is made of, so saving a city can store the app beside it. */
const offlineList = (): Plugin => ({
  name: "offline-list",
  apply: "build",
  generateBundle(_, bundle) {
    const toys = readdirSync("public/toys").map((f) => `/toys/${f}`);
    const built = Object.keys(bundle).filter((f) => !f.endsWith(".map")).map((f) => `/${f}`);
    this.emitFile({ type: "asset", fileName: "offline.json", source: JSON.stringify([...new Set(["/index.html", "/favicon.svg", ...toys, ...built])]) });
  },
});

export default defineConfig({
  plugins: [react(), offlineList()],
  // The map draws in a module worker, which must not be pre-bundled with the rest.
  worker: { format: "es" },
  optimizeDeps: { exclude: ["maplibre-gl"] },
});
