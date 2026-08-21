import { resolve } from "node:path";
import { defineConfig } from "vite";

export default defineConfig({
  build: {
    emptyOutDir: false,
    lib: {
      entry: resolve(import.meta.dirname, "src/preload/index.ts"),
      formats: ["cjs"],
    },
    minify: false,
    outDir: "dist/preload",
    rollupOptions: {
      external: ["electron"],
      output: {
        entryFileNames: "index.cjs",
      },
    },
    sourcemap: true,
    // Electron 43 bundles Node 24; this is not the .node-version toolchain.
    target: "node24",
  },
  define: {
    "process.env.NODE_ENV": "process.env.NODE_ENV",
  },
});
