import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";

const DEV_SERVER_HOST = "127.0.0.1";
const DEV_SERVER_PORT = 5173;

export default defineConfig({
	root: "src/renderer",
	plugins: [react(), tailwindcss(), packagedRendererCspPlugin()],
	base: "./",
	build: {
		outDir: "../../dist/renderer",
		emptyOutDir: true,
	},
	server: {
		host: DEV_SERVER_HOST,
		port: DEV_SERVER_PORT,
		strictPort: true,
	},
});

// Must match the connect-src directive written in src/renderer/index.html.
const DEV_SERVER_CONNECT_SRC = `connect-src 'self' ws://${DEV_SERVER_HOST}:${DEV_SERVER_PORT}`;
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
