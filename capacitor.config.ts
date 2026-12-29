import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "app.waylore",
  appName: "Waylore",
  webDir: "dist",
  backgroundColor: "#d7f64a",
  zoomEnabled: false,
  plugins: { SystemBars: { insetsHandling: "css", style: "LIGHT" } },
};

export default config;
