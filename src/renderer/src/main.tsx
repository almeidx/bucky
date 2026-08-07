import React from "react";
import { createRoot } from "react-dom/client";
import { AppRouter } from "./router.js";
import { applyInitialThemeMode } from "./state/themeModeStore.js";
import "./styles/app.css";
import "./styles/browser.css";
import "./styles/inspector.css";
import "./styles/workspace.css";

applyInitialThemeMode();

const root = document.getElementById("root");
if (!root) {
  throw new Error("Missing root element.");
}

createRoot(root).render(
  <React.StrictMode>
    <AppRouter />
  </React.StrictMode>,
);
