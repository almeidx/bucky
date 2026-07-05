import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig, type Plugin } from "vite";

export default defineConfig({
  root: "src/renderer",
  plugins: [react(), tailwindcss(), packagedRendererCspPlugin()],
  base: "./",
  build: {
    outDir: "../../dist/renderer",
    emptyOutDir: true,
  },
  server: {
    host: "127.0.0.1",
    port: 5173,
    strictPort: true,
  },
});

const DEV_SERVER_CONNECT_SRC = "connect-src 'self' ws://127.0.0.1:5173";
const PACKAGED_CONNECT_SRC = "connect-src 'self'";

export function packagedRendererCspPlugin(): Plugin {
  return {
    name: "bucky-packaged-renderer-csp",
    apply: "build",
    transformIndexHtml(html) {
      return html.replaceAll(DEV_SERVER_CONNECT_SRC, PACKAGED_CONNECT_SRC);
    },
  };
}
