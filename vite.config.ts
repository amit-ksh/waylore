import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  // The map draws in a module worker, which must not be pre-bundled with the rest.
  worker: { format: "es" },
  optimizeDeps: { exclude: ["maplibre-gl"] },
});
