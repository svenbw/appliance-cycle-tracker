import { defineConfig } from "vite";

export default defineConfig({
  build: {
    lib: {
      entry: "src/appliance-cycle-card.ts",
      formats: ["es"],
      fileName: () => "appliance-cycle-card.js",
    },
    outDir: "../custom_components/appliance_cycle/www",
    emptyOutDir: true,
    target: "es2021",
    minify: true,
  },
});
