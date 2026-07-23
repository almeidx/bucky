import React from "react";
import { createRoot } from "react-dom/client";
import { AppRouter } from "./router.js";
import "./styles/app.css";
import "./styles/browser.css";
import "./styles/inspector.css";
import "./styles/transfer.css";
import "./styles/workspace.css";

const root = document.getElementById("root");
if (!root) {
  throw new Error("Missing root element.");
}

createRoot(root).render(
  <React.StrictMode>
    <AppRouter />
  </React.StrictMode>,
);
