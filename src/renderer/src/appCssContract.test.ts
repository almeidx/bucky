import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";

const cssPath = "src/renderer/src/styles/app.css";

describe("app CSS layout contract", () => {
  it("keeps the explorer shell as a dense desktop split view", async () => {
    const css = await readFile(cssPath, "utf8");

    expectDeclarations(css, ".app-shell", [
      ["display", "grid"],
      ["grid-template-columns", "304px minmax(0, 1fr)"],
      ["overflow", "hidden"],
      ["padding", "0"],
    ]);
    expectDeclarations(css, ".workspace", [
      ["display", "grid"],
      ["grid-template-rows", "auto auto minmax(0, 1fr) auto"],
      ["min-width", "0"],
      ["min-height", "0"],
    ]);
    expectDeclarations(css, ".topbar", [["grid-row", "1"]]);
    expectDeclarations(css, ".tabs", [
      ["display", "flex"],
      ["align-items", "center"],
      ["gap", "8px"],
      ["min-height", "32px"],
      ["overflow-x", "auto"],
      ["overflow-y", "hidden"],
      ["scrollbar-width", "none"],
    ]);
    expectDeclarations(css, ".warning-stack", [["grid-row", "2"]]);
    expectDeclarations(css, ".content-grid", [
      ["grid-row", "3"],
      ["display", "grid"],
      ["min-height", "0"],
      ["grid-template-columns", "minmax(0, 1fr) 374px"],
    ]);
    expectDeclarations(css, ".content-grid.inspector-closed", [
      ["grid-template-columns", "minmax(0, 1fr)"],
    ]);
    expectDeclarations(css, ".tab", [
      ["display", "grid"],
      ["grid-template-columns", "minmax(0, 1fr) 28px"],
      ["align-items", "center"],
    ]);
    expectDeclarations(css, ".tab-activate", [
      ["display", "grid"],
      ["min-width", "0"],
      ["height", "100%"],
      ["overflow", "hidden"],
    ]);
    expectDeclarations(css, ".tab-title", [
      ["display", "block"],
      ["min-width", "0"],
      ["overflow", "hidden"],
      ["text-overflow", "ellipsis"],
      ["white-space", "nowrap"],
    ]);
    expectDeclarations(css, ".tab-close", [
      ["align-self", "center"],
      ["justify-self", "center"],
      ["width", "26px"],
      ["height", "26px"],
    ]);
    expectDeclarations(css, ".tab-close svg", [
      ["width", "14px"],
      ["height", "14px"],
    ]);
  });

  it("keeps the app chrome full bleed without an inner frame", async () => {
    const css = await readFile(cssPath, "utf8");

    expectDeclarations(css, "body", [
      ["margin", "0"],
      ["min-width", "960px"],
      ["min-height", "640px"],
    ]);
    expectDeclarations(css, ".app-shell", [
      ["width", "100vw"],
      ["height", "100vh"],
      ["padding", "0"],
    ]);
    expectDeclarations(css, ".sidebar", [
      ["border", "0"],
      ["border-radius", "0"],
    ]);
    expectDeclarations(css, ".workspace", [
      ["border", "0"],
      ["border-radius", "0"],
      ["box-shadow", "none"],
    ]);
  });

  it("keeps the app-wide upload drop target visually bounded", async () => {
    const css = await readFile(cssPath, "utf8");

    expectDeclarations(css, ".app-shell", [["position", "relative"]]);
    expectDeclarations(css, ".app-shell.upload-dragging::after", [
      ["position", "absolute"],
      ["z-index", "30"],
      ["inset", "8px"],
      ["border", "2px solid var(--accent)"],
      ["border-radius", "8px"],
      ["pointer-events", "none"],
      ["content", '""'],
    ]);
  });

  it("keeps sidebar lists compact and readable", async () => {
    const css = await readFile(cssPath, "utf8");

    expect(css).not.toContain(".brand");
    expectDeclarations(css, ".sidebar", [
      ["display", "flex"],
      ["min-height", "0"],
      ["flex-direction", "column"],
      ["gap", "14px"],
      ["padding", "12px"],
      ["border-right", "1px solid #d8dde5"],
    ]);
    expectDeclarations(css, ".section-title", [
      ["justify-content", "space-between"],
      ["font-size", "12px"],
      ["letter-spacing", "0"],
      ["text-transform", "uppercase"],
    ]);
    expectDeclarations(css, ".section-heading", [["min-width", "0"]]);
    expectDeclarations(css, ".section-count", [
      ["font-weight", "600"],
      ["text-transform", "none"],
    ]);
    expectDeclarations(css, ".connection-list", [
      ["display", "flex"],
      ["min-height", "0"],
      ["flex-direction", "column"],
      ["gap", "4px"],
      ["overflow", "auto"],
    ]);
    expectDeclarations(css, ".bucket-list", [
      ["display", "flex"],
      ["min-height", "0"],
      ["flex-direction", "column"],
      ["gap", "4px"],
      ["overflow", "auto"],
    ]);
    expectDeclarations(css, ".connection", [
      ["grid-template-columns", "32px minmax(0, 1fr)"],
      ["min-height", "58px"],
      ["border-radius", "8px"],
    ]);
    expectDeclarations(css, ".bucket", [
      ["display", "grid"],
      ["grid-template-columns", "18px minmax(0, 1fr) auto"],
      ["align-items", "center"],
      ["width", "100%"],
      ["min-height", "38px"],
      ["gap", "9px"],
    ]);
    expectDeclarations(css, ".connection strong", [
      ["display", "block"],
      ["overflow", "hidden"],
      ["text-overflow", "ellipsis"],
      ["white-space", "nowrap"],
    ]);
    expectDeclarations(css, ".bucket span", [
      ["display", "block"],
      ["overflow", "hidden"],
      ["text-overflow", "ellipsis"],
      ["white-space", "nowrap"],
    ]);
    expectDeclarations(css, ".bucket .status-detail", [["color", "var(--error)"]]);
    expectDeclarations(css, ".bucket.active", [["border-left", "4px solid #0b65c2"]]);
    expectDeclarations(css, ".bucket-status", [
      ["grid-template-columns", "18px minmax(0, 1fr)"],
      ["align-items", "start"],
      ["border", "1px solid var(--border)"],
      ["border-radius", "8px"],
    ]);
    expectDeclarations(css, ".bucket-status.error", [
      ["border-color", "var(--warning-border)"],
      ["color", "var(--warning-text)"],
      ["background", "var(--warning-bg)"],
    ]);
    expectDeclarations(css, ".bucket-status-copy", [["min-width", "0"]]);
    expectDeclarations(css, ".bucket-status strong", [["display", "block"]]);
    expectDeclarations(css, ".bucket-status span", [["display", "block"]]);
    expectDeclarations(css, ".bucket-status-action", [
      ["grid-column", "2"],
      ["justify-self", "start"],
      ["height", "30px"],
      ["margin-top", "6px"],
      ["padding", "0 10px"],
    ]);
    expectDeclarations(css, ".capabilities", [
      ["margin-top", "auto"],
      ["flex-wrap", "wrap"],
      ["font-size", "12px"],
    ]);
    expectDeclarations(css, ".capabilities span", [
      ["padding", "3px 7px"],
      ["border", "1px solid #d8dde5"],
      ["border-radius", "6px"],
    ]);
  });

  it("keeps the object browser stable for large S3 listings", async () => {
    const css = await readFile(cssPath, "utf8");

    expectDeclarations(css, ".browser-panel", [
      ["display", "grid"],
      ["grid-template-rows", "minmax(0, 1fr)"],
      ["background", "var(--surface)"],
    ]);
    expectDeclarations(css, ".browser-panel.upload-dragging", [
      ["outline", "2px solid var(--accent)"],
      ["outline-offset", "-6px"],
      ["background", "var(--accent-soft)"],
    ]);
    expectDeclarations(css, ".toolbar-filter-status", [
      ["display", "inline-flex"],
      ["min-width", "0"],
      ["align-items", "center"],
      ["gap", "8px"],
    ]);
    expectDeclarations(css, ".object-table", [
      ["min-height", "0"],
      ["overflow", "auto"],
    ]);
    expectDeclarations(css, "table", [
      ["width", "100%"],
      ["border-collapse", "collapse"],
      ["table-layout", "fixed"],
    ]);
    expectDeclarations(css, "th", [
      ["height", "38px"],
      ["border-bottom", "1px solid var(--border-soft)"],
      ["overflow", "hidden"],
      ["text-overflow", "ellipsis"],
      ["white-space", "nowrap"],
    ]);
    expectDeclarations(css, "thead th", [
      ["color", "var(--text-secondary)"],
      ["background", "var(--surface)"],
    ]);
    expectDeclarations(css, "tbody th", [["color", "var(--text)"]]);
    expectDeclarations(css, "td", [["color", "var(--text-secondary)"]]);
    expectDeclarations(css, ".row-name", [
      ["min-width", "0"],
      ["overflow", "hidden"],
      ["text-overflow", "ellipsis"],
    ]);
    expectDeclarations(css, ".empty-state", [
      ["display", "grid"],
      ["gap", "10px"],
      ["min-height", "120px"],
      ["place-items", "center"],
      ["text-align", "center"],
    ]);
    expectDeclarations(css, ".empty-state-action", [
      ["display", "inline-flex"],
      ["min-height", "32px"],
      ["align-items", "center"],
      ["gap", "6px"],
      ["padding", "0 10px"],
    ]);
    expectDeclarations(css, ".empty-state-action svg", [
      ["width", "16px"],
      ["height", "16px"],
    ]);
  });

  it("keeps dark-mode table chrome on theme surfaces", async () => {
    const css = await readFile(cssPath, "utf8");
    const automaticDarkMode = mediaRule(css, "@media (prefers-color-scheme: dark)");
    const explicitDarkMode = css.slice(css.indexOf(':root[data-theme="dark"]'));

    const darkSurfaceTokens: [string, string][] = [
      ["--surface", "#1f2024"],
      ["--surface-muted", "#25262b"],
      ["--surface-subtle", "#2b2c31"],
      ["--text", "#f4f4f5"],
      ["--text-secondary", "#d4d4d8"],
    ];
    expectDeclarations(explicitDarkMode, ':root[data-theme="dark"]', darkSurfaceTokens);
    expectDeclarations(automaticDarkMode, ':root:not([data-theme="light"])', darkSurfaceTokens);
    expectDeclarations(css, "thead th", [
      ["color", "var(--text-secondary)"],
      ["background", "var(--surface)"],
    ]);
    expectDeclarations(css, "tbody th", [
      ["color", "var(--text)"],
      ["background", "transparent"],
    ]);
    expectDeclarations(css, "td", [["color", "var(--text-secondary)"]]);
    expect(css).not.toContain("thead th {\n  background: #ffffff;");
  });

  it("keeps object table headers aligned and pinned while scrolling", async () => {
    const css = await readFile(cssPath, "utf8");

    expectDeclarations(css, "thead th", [
      ["position", "sticky"],
      ["top", "0"],
      ["z-index", "1"],
      ["padding", "0 8px"],
      ["font-size", "13px"],
      ["font-weight", "600"],
    ]);
    expectDeclarations(css, "thead th .sort", [
      ["width", "100%"],
      ["justify-content", "flex-start"],
      ["color", "inherit"],
      ["font-weight", "600"],
    ]);
    expectDeclarations(css, "thead th .sort svg", [["margin-left", "auto"]]);
  });

  it("keeps object row status pills bounded and readable", async () => {
    const css = await readFile(cssPath, "utf8");

    expectDeclarations(css, 'tbody th[scope="row"]', [
      ["display", "flex"],
      ["align-items", "center"],
      ["gap", "9px"],
    ]);
    expectDeclarations(css, ".row-name", [
      ["flex", "0 1 auto"],
      ["min-width", "0"],
      ["overflow", "hidden"],
      ["text-overflow", "ellipsis"],
    ]);
    expectDeclarations(css, ".row-status", [
      ["flex", "0 1 auto"],
      ["max-width", "240px"],
      ["overflow", "hidden"],
      ["text-overflow", "ellipsis"],
      ["white-space", "nowrap"],
    ]);
    expectDeclarations(css, ".row-status.warning", [
      ["color", "#805d12"],
      ["background", "#fff7dc"],
    ]);
    expectDeclarations(css, ".row-status.error", [
      ["color", "#b42318"],
      ["background", "#fee2e2"],
    ]);
  });

  it("keeps toolbar path and filter controls constrained", async () => {
    const css = await readFile(cssPath, "utf8");

    expectDeclarations(css, ".toolbar", [
      ["display", "flex"],
      ["align-items", "center"],
      ["gap", "8px"],
      ["min-width", "0"],
    ]);
    expectDeclarations(css, ".pathbar", [
      ["display", "grid"],
      ["height", "38px"],
      ["grid-template-columns", "auto minmax(0, 1fr)"],
      ["flex", "1"],
    ]);
    expectDeclarations(css, ".bucket-filter", [
      ["display", "grid"],
      ["height", "38px"],
      ["width", "min(320px, 28vw)"],
      ["grid-template-columns", "auto minmax(0, 1fr)"],
    ]);
    expectDeclarations(css, ".pathbar input", [
      ["width", "100%"],
      ["min-width", "0"],
      ["border", "0"],
      ["outline", "none"],
    ]);
    expectDeclarations(css, ".bucket-filter input", [
      ["width", "100%"],
      ["min-width", "0"],
      ["border", "0"],
      ["outline", "none"],
    ]);
    expectDeclarations(css, ".loaded-count", [
      ["display", "inline-flex"],
      ["min-width", "56px"],
      ["justify-content", "flex-end"],
      ["font-variant-numeric", "tabular-nums"],
    ]);
    expectDeclarations(css, ".filter-scope", [
      ["max-width", "210px"],
      ["overflow", "hidden"],
      ["text-overflow", "ellipsis"],
      ["white-space", "nowrap"],
    ]);
  });

  it("aligns reusable app buttons", async () => {
    const css = await readFile(cssPath, "utf8");

    expectDeclarations(css, "button", [
      ["display", "inline-flex"],
      ["align-items", "center"],
      ["justify-content", "center"],
      ["gap", "6px"],
      ["line-height", "1.2"],
    ]);
    expectDeclarations(css, "svg", [
      ["width", "16px"],
      ["height", "16px"],
      ["flex", "0 0 auto"],
    ]);
    expectDeclarations(css, ".icon-button", [["gap", "0"]]);
    expectDeclarations(css, ".app-button", [["min-width", "0"]]);
    expectDeclarations(css, ".primary-button", [
      ["border-color", "var(--primary-action)"],
      ["background", "var(--primary-action)"],
    ]);
    expectDeclarations(css, ".danger-button", [["color", "#b42318"]]);
  });

  it("keeps status indicators fixed and semantic", async () => {
    const css = await readFile(cssPath, "utf8");

    expectDeclarations(css, ".status-dot", [
      ["width", "10px"],
      ["height", "10px"],
      ["border-radius", "50%"],
    ]);
    expectDeclarations(css, ".status-dot.verified", [["background", "#2fa14f"]]);
    expectDeclarations(css, ".status-dot.error", [["background", "#d94a42"]]);
    expectDeclarations(css, ".status-dot.loading", [["background", "#d89b18"]]);
    expectDeclarations(css, ".status-dot.skipped", [["background", "#7c8aa0"]]);
  });

  it("keeps danger dialog warnings visually distinct", async () => {
    const css = await readFile(cssPath, "utf8");
    const explicitDarkMode = css.slice(css.indexOf(':root[data-theme="dark"]'));

    expectDeclarations(css, ".danger", [["color", "#b42318"]]);
    expectDeclarations(css, ".danger", [["color", "var(--danger)"]]);
    expectDeclarations(css, ".danger-button", [["color", "var(--danger)"]]);
    expectDeclarations(explicitDarkMode, ':root[data-theme="dark"]', [["--danger", "#fca5a5"]]);
  });

  it("keeps modal dialogs bounded with stable close controls", async () => {
    const css = await readFile(cssPath, "utf8");
    const narrowWindow = mediaRule(css, "@media (max-width: 760px)");

    expectDeclarations(css, ".modal-backdrop", [
      ["position", "fixed"],
      ["inset", "0"],
      ["z-index", "30"],
      ["display", "grid"],
      ["place-items", "start center"],
      ["padding-top", "9vh"],
      ["background", "#0f172a66"],
    ]);
    expectDeclarations(css, ".modal", [
      ["position", "relative"],
      ["width", "min(720px, calc(100vw - 48px))"],
      ["max-height", "82vh"],
      ["overflow", "auto"],
      ["border-radius", "10px"],
      ["padding", "18px"],
    ]);
    expectDeclarations(css, ".modal-close", [
      ["position", "absolute"],
      ["top", "12px"],
      ["right", "12px"],
      ["width", "30px"],
      ["height", "30px"],
      ["padding", "0"],
    ]);
    expectDeclarations(narrowWindow, ".modal-backdrop", [
      ["padding-top", "0"],
      ["place-items", "stretch"],
    ]);
  });

  it("keeps warning strips compact and themeable", async () => {
    const css = await readFile(cssPath, "utf8");

    expectDeclarations(css, ".warning-stack", [
      ["grid-row", "2"],
      ["display", "grid"],
    ]);
    expectDeclarations(css, ".warning-strip", [
      ["display", "flex"],
      ["align-items", "center"],
      ["gap", "8px"],
      ["padding", "8px 14px"],
      ["border-bottom", "1px solid #edd8a2"],
    ]);
    expectDeclarations(css, ".warning-strip span", [
      ["min-width", "0"],
      ["flex", "1"],
    ]);
    expectDeclarations(css, ".warning-dismiss", [["margin-left", "auto"]]);
    expectDeclarations(css, ".warning-strip", [
      ["border-color", "var(--warning-border)"],
      ["color", "var(--warning-text)"],
      ["background", "var(--warning-bg)"],
    ]);
    expectDeclarations(css, ".inline-warning", [
      ["border-color", "var(--warning-border)"],
      ["color", "var(--warning-text)"],
      ["background", "var(--warning-bg)"],
    ]);
  });

  it("keeps inspector, status, and drawer panes bounded", async () => {
    const css = await readFile(cssPath, "utf8");

    expectDeclarations(css, ".statusbar", [
      ["display", "flex"],
      ["height", "30px"],
      ["justify-content", "space-between"],
    ]);
    expectDeclarations(css, ".statusbar-group", [
      ["display", "flex"],
      ["min-width", "0"],
      ["align-items", "center"],
      ["gap", "12px"],
    ]);
    expectDeclarations(css, ".statusbar-group:first-child", [["flex", "1 1 auto"]]);
    expectDeclarations(css, ".statusbar-group span", [
      ["min-width", "0"],
      ["overflow", "hidden"],
      ["text-overflow", "ellipsis"],
      ["white-space", "nowrap"],
    ]);
    expectDeclarations(css, ".statusbar-context", [
      ["flex", "0 1 auto"],
      ["justify-content", "flex-end"],
    ]);
    expectDeclarations(css, ".inspector", [
      ["border-left", "1px solid #dfe3e9"],
      ["overflow-x", "hidden"],
      ["overflow-y", "auto"],
    ]);
    expectDeclarations(css, ".inspector-body", [
      ["display", "grid"],
      ["min-width", "0"],
    ]);
    expectDeclarations(css, ".inspector.collapsed", [["display", "none"]]);
    expectDeclarations(css, "dl", [["min-width", "0"]]);
    expectDeclarations(css, "dd", [
      ["min-width", "0"],
      ["overflow-wrap", "anywhere"],
      ["word-break", "break-word"],
    ]);
    expectDeclarations(css, ".inspector-actions", [
      ["min-width", "0"],
      ["flex-wrap", "wrap"],
    ]);
    expectDeclarations(css, ".inspector-actions button", [
      ["flex", "1 1 128px"],
      ["min-width", "0"],
      ["max-width", "100%"],
    ]);
    expectDeclarations(css, ".transfer-drawer", [["grid-row", "4"]]);
    expectDeclarations(css, ".diagnostics-panel", [
      ["display", "grid"],
      ["grid-template-rows", "auto auto minmax(0, 1fr)"],
      ["max-height", "calc(100vh - 24px)"],
      ["overflow", "hidden"],
    ]);
    expectDeclarations(css, ".diagnostics-list", [
      ["min-height", "0"],
      ["overflow", "auto"],
    ]);
  });

  it("keeps empty shell states compact and actionable", async () => {
    const css = await readFile(cssPath, "utf8");

    expectDeclarations(css, ".empty-state", [
      ["display", "grid"],
      ["gap", "10px"],
      ["min-height", "120px"],
      ["place-items", "center"],
      ["text-align", "center"],
    ]);
    expectDeclarations(css, ".empty-state-action", [
      ["display", "inline-flex"],
      ["min-height", "32px"],
      ["align-items", "center"],
      ["gap", "6px"],
      ["padding", "0 10px"],
      ["color", "var(--accent)"],
    ]);
    expectDeclarations(css, ".empty-state-action svg", [
      ["width", "16px"],
      ["height", "16px"],
    ]);
    expectDeclarations(css, ".statusbar button", [
      ["min-height", "22px"],
      ["padding", "2px 8px"],
    ]);
  });

  it("keeps connection import lists compact and bounded", async () => {
    const css = await readFile(cssPath, "utf8");

    expectDeclarations(css, ".import-list", [
      ["display", "flex"],
      ["min-height", "0"],
      ["flex-direction", "column"],
      ["gap", "4px"],
      ["overflow", "auto"],
    ]);
    expectDeclarations(css, ".import-list button", [
      ["display", "grid"],
      ["grid-template-columns", "18px minmax(0, 1fr) auto"],
      ["align-items", "center"],
      ["width", "100%"],
      ["min-height", "38px"],
      ["gap", "9px"],
      ["text-align", "left"],
    ]);
    expectDeclarations(css, ".connection-import-panel", [
      ["display", "grid"],
      ["gap", "10px"],
    ]);
    expectDeclarations(css, ".connection-import-list", [
      ["max-height", "138px"],
      ["padding", "4px"],
      ["border-radius", "6px"],
      ["background", "#f8fafc"],
    ]);
    expectDeclarations(css, ".connection-import-warning", [
      ["display", "grid"],
      ["grid-template-columns", "18px minmax(0, 1fr) auto"],
      ["align-items", "start"],
    ]);
    expectDeclarations(css, ".connection-import-warning .result-summary", [
      ["grid-column", "2 / -1"],
      ["margin", "0"],
    ]);
    expectDeclarations(css, ".connection-import-warning button", [
      ["grid-column", "2 / -1"],
      ["justify-self", "start"],
    ]);
  });

  it("keeps inspector detail rows from creating horizontal scroll", async () => {
    const css = await readFile(cssPath, "utf8");

    expectDeclarations(css, ".inspector-hero", [
      ["display", "grid"],
      ["min-width", "0"],
      ["justify-items", "center"],
      ["text-align", "center"],
    ]);
    expectDeclarations(css, ".inspector h2", [
      ["overflow-wrap", "anywhere"],
      ["text-align", "center"],
    ]);
    expectDeclarations(css, "dl", [
      ["display", "grid"],
      ["min-width", "0"],
      ["grid-template-columns", "130px minmax(0, 1fr)"],
      ["gap", "10px"],
      ["padding", "18px"],
    ]);
    expectDeclarations(css, "dd", [
      ["min-width", "0"],
      ["overflow-wrap", "anywhere"],
      ["text-align", "right"],
      ["word-break", "break-word"],
    ]);
  });

  it("keeps diagnostics content scrollable inside the fixed panel", async () => {
    const css = await readFile(cssPath, "utf8");

    expectDeclarations(css, ".diagnostics-panel", [
      ["position", "fixed"],
      ["top", "12px"],
      ["right", "12px"],
      ["bottom", "12px"],
      ["width", "420px"],
      ["max-height", "calc(100vh - 24px)"],
      ["overflow", "hidden"],
    ]);
    expectDeclarations(css, ".diagnostics-controls", [
      ["display", "grid"],
      ["gap", "5px"],
      ["padding", "10px 12px"],
    ]);
    expectDeclarations(css, ".diagnostics-controls label", [
      ["display", "flex"],
      ["align-items", "center"],
      ["gap", "8px"],
    ]);
    expectDeclarations(css, ".diagnostics-panel dl", [
      ["display", "grid"],
      ["grid-template-columns", "max-content minmax(0, 1fr)"],
    ]);
    expectDeclarations(css, ".diagnostics-panel dd", [
      ["min-width", "0"],
      ["overflow-wrap", "anywhere"],
    ]);
    expectDeclarations(css, ".diagnostics-panel pre", [
      ["max-height", "120px"],
      ["overflow", "auto"],
      ["white-space", "pre-wrap"],
    ]);
  });

  it("keeps transfer drawer rows compact and clipped", async () => {
    const css = await readFile(cssPath, "utf8");

    expectDeclarations(css, ".transfer-drawer", [
      ["grid-row", "4"],
      ["min-height", "0"],
      ["border-top", "1px solid #dfe3e9"],
    ]);
    expectDeclarations(css, ".drawer-header", [
      ["height", "36px"],
      ["justify-content", "space-between"],
      ["padding", "0 14px"],
    ]);
    expectDeclarations(css, ".drawer-header span", [
      ["flex", "0 0 auto"],
      ["overflow", "hidden"],
      ["text-overflow", "ellipsis"],
      ["white-space", "nowrap"],
    ]);
    expectDeclarations(css, ".drawer-header small", [
      ["flex", "1 1 auto"],
      ["overflow", "hidden"],
      ["text-overflow", "ellipsis"],
      ["white-space", "nowrap"],
    ]);
    expectDeclarations(css, ".transfer-list", [
      ["display", "flex"],
      ["max-height", "132px"],
      ["flex-direction", "column"],
      ["gap", "6px"],
      ["overflow", "auto"],
    ]);
    expectDeclarations(css, ".transfer-item", [
      ["display", "grid"],
      ["min-width", "0"],
      ["grid-template-columns", "auto minmax(0, 1fr) auto auto auto auto"],
      ["align-items", "center"],
      ["gap", "8px"],
    ]);
    expectDeclarations(css, ".transfer-summary", [
      ["display", "grid"],
      ["min-width", "0"],
      ["gap", "2px"],
    ]);
    expectDeclarations(css, ".transfer-summary small", [
      ["overflow", "hidden"],
      ["text-overflow", "ellipsis"],
      ["white-space", "nowrap"],
    ]);
    expectDeclarations(css, ".operation-report-list", [
      ["display", "flex"],
      ["max-height", "172px"],
      ["flex-direction", "column"],
      ["gap", "8px"],
      ["overflow", "auto"],
    ]);
    expectDeclarations(css, ".operation-report", [
      ["display", "grid"],
      ["gap", "8px"],
      ["padding", "8px"],
      ["border", "1px solid #dfe3e9"],
      ["border-radius", "6px"],
    ]);
    expectDeclarations(css, ".operation-report header", [
      ["display", "grid"],
      ["min-width", "0"],
      ["grid-template-columns", "auto minmax(0, 1fr) auto"],
      ["align-items", "center"],
      ["gap", "6px 8px"],
    ]);
    expectDeclarations(css, ".operation-report header button", [["grid-column", "3"]]);
    expectDeclarations(css, ".operation-report ul", [
      ["display", "grid"],
      ["gap", "6px"],
      ["margin", "0"],
      ["padding", "0"],
      ["list-style", "none"],
    ]);
    expectDeclarations(css, ".operation-report li", [
      ["display", "grid"],
      ["min-width", "0"],
      ["grid-template-columns", "auto minmax(0, 1fr) auto"],
      ["align-items", "center"],
      ["gap", "6px 8px"],
    ]);
    expectDeclarations(css, ".operation-report small", [
      ["grid-column", "2"],
      ["min-width", "0"],
      ["overflow", "hidden"],
      ["text-overflow", "ellipsis"],
      ["white-space", "nowrap"],
    ]);
  });

  it("keeps transfer report surfaces visually separated and themeable", async () => {
    const css = await readFile(cssPath, "utf8");

    expectDeclarations(css, ".transfer-drawer", [["background", "#f8f9fb"]]);
    expectDeclarations(css, ".transfer-list", [["padding", "0 10px 10px"]]);
    expectDeclarations(css, ".transfer-item", [
      ["padding", "8px"],
      ["border", "1px solid #dfe3e9"],
      ["border-radius", "6px"],
      ["background", "#ffffff"],
    ]);
    expectDeclarations(css, ".transfer-summary small", [["color", "var(--text-muted)"]]);
    expectDeclarations(css, ".operation-report-list", [["padding", "0 10px 10px"]]);
    expectDeclarations(css, ".operation-report", [["background", "#ffffff"]]);
    expectDeclarations(css, ".operation-report small", [["color", "#6b7280"]]);
    expectDeclarations(css, ".transfer-drawer", [
      ["border-color", "var(--border)"],
      ["background", "var(--surface-muted)"],
    ]);
    expectDeclarations(css, ".transfer-item", [
      ["border-color", "var(--border)"],
      ["background", "var(--surface)"],
    ]);
    expectDeclarations(css, ".operation-report", [
      ["border-color", "var(--border)"],
      ["background", "var(--surface)"],
    ]);
  });

  it("keeps the inspector from crowding narrower windows", async () => {
    const css = await readFile(cssPath, "utf8");
    const narrowWindow = mediaRule(css, "@media (max-width: 1100px)");

    expectDeclarations(narrowWindow, ".app-shell", [
      ["grid-template-columns", "250px minmax(0, 1fr)"],
    ]);
    expectDeclarations(narrowWindow, ".content-grid", [
      ["grid-template-columns", "minmax(0, 1fr)"],
    ]);
    expectDeclarations(narrowWindow, ".inspector", [["display", "none"]]);
  });

  it("keeps the preview popover bounded and scrollable", async () => {
    const css = await readFile(cssPath, "utf8");
    const narrowWindow = mediaRule(css, "@media (max-width: 760px)");

    expectDeclarations(css, ".preview-backdrop", [
      ["z-index", "60"],
      ["place-items", "center"],
      ["padding", "32px"],
    ]);
    expectDeclarations(css, ".preview-popover", [
      ["position", "relative"],
      ["display", "grid"],
      ["grid-template-rows", "auto minmax(0, 1fr) auto"],
      ["width", "min(1040px, calc(100vw - 64px))"],
      ["height", "min(760px, calc(100vh - 64px))"],
      ["min-width", "0"],
      ["overflow", "hidden"],
      ["padding", "0"],
    ]);
    expectDeclarations(css, ".preview-popover-header", [
      ["display", "grid"],
      ["grid-template-columns", "auto minmax(0, 1fr) auto auto"],
      ["align-items", "center"],
      ["gap", "12px"],
      ["min-width", "0"],
    ]);
    expectDeclarations(css, ".preview-popover-title", [["min-width", "0"]]);
    expectDeclarations(css, ".preview-popover-title h2", [
      ["min-width", "0"],
      ["overflow", "hidden"],
      ["text-overflow", "ellipsis"],
      ["white-space", "nowrap"],
    ]);
    expectDeclarations(css, ".preview-popover-body", [
      ["min-width", "0"],
      ["min-height", "0"],
      ["overflow", "auto"],
    ]);
    expectDeclarations(css, ".preview-popover .preview-image", [
      ["display", "block"],
      ["max-width", "100%"],
      ["max-height", "100%"],
    ]);
    expectDeclarations(css, ".preview-popover .preview-text", [
      ["box-sizing", "border-box"],
      ["width", "100%"],
      ["min-height", "100%"],
      ["max-height", "none"],
    ]);
    expectDeclarations(css, ".preview-popover-actions", [
      ["display", "flex"],
      ["flex-wrap", "wrap"],
      ["justify-content", "flex-end"],
      ["gap", "8px"],
      ["padding", "12px 16px"],
      ["border-top", "1px solid #e1e5eb"],
      ["background", "#f8fafc"],
    ]);
    expectDeclarations(css, ".preview-popover-actions", [
      ["border-color", "var(--border-soft)"],
      ["background", "var(--surface-subtle)"],
    ]);
    expectDeclarations(narrowWindow, ".preview-backdrop", [["padding", "0"]]);
    expectDeclarations(narrowWindow, ".preview-popover", [
      ["width", "100vw"],
      ["height", "100vh"],
      ["border-radius", "0"],
    ]);
    expectDeclarations(narrowWindow, ".preview-popover-header", [
      ["grid-template-columns", "auto minmax(0, 1fr)"],
    ]);
    expectDeclarations(narrowWindow, ".preview-find", [
      ["grid-column", "1 / -1"],
      ["width", "100%"],
    ]);
  });

  it("keeps overlay stacking order predictable", async () => {
    const css = await readFile(cssPath, "utf8");

    expectDeclarations(css, ".preview-backdrop", [["z-index", "60"]]);
    expectDeclarations(css, ".context-menu", [["z-index", "40"]]);
    expectDeclarations(css, ".modal-backdrop", [["z-index", "30"]]);
    expectDeclarations(css, ".app-shell.upload-dragging::after", [["z-index", "30"]]);
  });

  it("keeps preview find controls aligned and readable", async () => {
    const css = await readFile(cssPath, "utf8");

    expectDeclarations(css, ".preview-find", [
      ["display", "grid"],
      ["height", "38px"],
      ["grid-template-columns", "auto minmax(0, 1fr) auto"],
      ["width", "min(320px, 28vw)"],
      ["align-items", "center"],
      ["gap", "8px"],
      ["padding", "0 10px"],
    ]);
    expectDeclarations(css, ".preview-find input", [
      ["width", "100%"],
      ["min-width", "0"],
      ["border", "0"],
      ["outline", "none"],
    ]);
    expectDeclarations(css, ".preview-find-count", [
      ["min-width", "64px"],
      ["font-size", "12px"],
      ["text-align", "right"],
      ["white-space", "nowrap"],
    ]);
    expectDeclarations(css, ".preview-find-match", [
      ["border-radius", "2px"],
      ["color", "var(--warning-text)"],
      ["background", "var(--warning-bg)"],
    ]);
  });

  it("keeps preview loading and message states centered and themeable", async () => {
    const css = await readFile(cssPath, "utf8");

    expectDeclarations(css, ".preview-popover .preview-message", [["min-height", "100%"]]);
    expectDeclarations(css, ".preview-loading", [
      ["min-height", "100%"],
      ["display", "grid"],
      ["gap", "10px"],
      ["place-items", "center"],
      ["text-align", "center"],
    ]);
    expectDeclarations(css, ".preview-loading", [["color", "var(--text-muted)"]]);
  });

  it("keeps single-file rename dialogs readable", async () => {
    const css = await readFile(cssPath, "utf8");

    expectDeclarations(css, ".rename-file-dialog", [["gap", "14px"]]);
    expectDeclarations(css, ".rename-file-summary", [
      ["display", "grid"],
      ["grid-template-columns", "max-content minmax(0, 1fr)"],
      ["gap", "6px 12px"],
      ["padding", "10px"],
      ["border", "1px solid #dfe3e9"],
      ["border-radius", "6px"],
      ["background", "#f8fafc"],
    ]);
    expectDeclarations(css, ".rename-file-summary dd", [
      ["min-width", "0"],
      ["margin", "0"],
      ["overflow-wrap", "anywhere"],
    ]);
    expectDeclarations(css, ".rename-file-field", [
      ["display", "grid"],
      ["gap", "6px"],
    ]);
    expectDeclarations(css, ".dialog-actions", [
      ["display", "flex"],
      ["flex-wrap", "wrap"],
      ["gap", "8px"],
    ]);
    expectDeclarations(css, ".dialog-actions button", [
      ["min-height", "34px"],
      ["padding", "0 12px"],
    ]);
  });

  it("keeps custom context menus compact and themeable", async () => {
    const css = await readFile(cssPath, "utf8");

    expectDeclarations(css, ".context-menu", [
      ["position", "fixed"],
      ["z-index", "40"],
      ["display", "grid"],
      ["min-width", "218px"],
      ["gap", "2px"],
      ["padding", "6px"],
    ]);
    expectDeclarations(css, ".context-menu button", [
      ["display", "flex"],
      ["min-width", "0"],
      ["height", "32px"],
      ["align-items", "center"],
      ["justify-content", "flex-start"],
      ["gap", "8px"],
      ["padding", "0 10px"],
      ["border-color", "transparent"],
      ["background", "transparent"],
      ["white-space", "nowrap"],
    ]);
    expectDeclarations(css, ".context-menu button svg", [
      ["width", "16px"],
      ["height", "16px"],
      ["flex", "0 0 auto"],
    ]);
    expectDeclarations(css, ".context-menu hr", [
      ["width", "100%"],
      ["height", "1px"],
      ["margin", "4px 0"],
      ["border", "0"],
      ["background", "#e1e5eb"],
    ]);
    expectDeclarations(css, ".context-menu", [
      ["border-color", "var(--border)"],
      ["background", "var(--surface)"],
    ]);
    expectDeclarations(css, ".diagnostics-panel", [["box-shadow", "0 18px 60px var(--shadow)"]]);
    expectDeclarations(css, ".context-menu", [["box-shadow", "0 18px 60px var(--shadow)"]]);
  });

  it("keeps the command palette bounded and scannable", async () => {
    const css = await readFile(cssPath, "utf8");

    expectDeclarations(css, ".modal-backdrop", [
      ["position", "fixed"],
      ["inset", "0"],
      ["z-index", "30"],
      ["display", "grid"],
      ["place-items", "start center"],
    ]);
    expectDeclarations(css, ".palette", [
      ["position", "relative"],
      ["width", "min(720px, calc(100vw - 48px))"],
      ["max-height", "82vh"],
      ["overflow", "auto"],
      ["display", "grid"],
      ["gap", "4px"],
      ["padding", "10px"],
    ]);
    expectDeclarations(css, ".palette input", [
      ["height", "42px"],
      ["padding", "0 10px"],
    ]);
    expectDeclarations(css, ".palette-results", [
      ["display", "grid"],
      ["gap", "4px"],
    ]);
    expectDeclarations(css, ".palette button", [
      ["height", "36px"],
      ["overflow", "hidden"],
      ["justify-content", "flex-start"],
      ["padding", "0 10px"],
      ["text-overflow", "ellipsis"],
      ["white-space", "nowrap"],
    ]);
    expectDeclarations(css, '.palette button[data-active="true"]', [
      ["border-color", "var(--accent-border)"],
      ["background", "var(--selected)"],
    ]);
    expectDeclarations(css, ".palette-empty", [
      ["display", "block"],
      ["margin", "0"],
      ["padding", "10px"],
      ["color", "var(--text-muted)"],
      ["font-size", "13px"],
    ]);
  });

  it("keeps shared modal shells bounded and actionable", async () => {
    const css = await readFile(cssPath, "utf8");

    expectDeclarations(css, ".modal", [
      ["position", "relative"],
      ["width", "min(720px, calc(100vw - 48px))"],
      ["max-height", "82vh"],
      ["overflow", "auto"],
      ["margin", "0"],
      ["padding", "18px"],
    ]);
    expectDeclarations(css, ".modal-close", [
      ["position", "absolute"],
      ["top", "12px"],
      ["right", "12px"],
      ["width", "30px"],
      ["height", "30px"],
      ["padding", "0"],
    ]);
    expectDeclarations(css, ".dialog-stack", [
      ["display", "grid"],
      ["gap", "10px"],
    ]);
    expectDeclarations(css, ".dialog-actions", [
      ["display", "flex"],
      ["flex-wrap", "wrap"],
      ["gap", "8px"],
    ]);
    expectDeclarations(css, ".dialog-actions button", [
      ["min-height", "34px"],
      ["padding", "0 12px"],
    ]);
    expectDeclarations(css, ".modal", [["box-shadow", "0 24px 80px var(--modal-shadow)"]]);
    expectDeclarations(css, ".modal-backdrop", [["background", "var(--overlay)"]]);
  });

  it("keeps result and validation panels compact", async () => {
    const css = await readFile(cssPath, "utf8");

    expectDeclarations(css, ".result-summary", [
      ["grid-template-columns", "minmax(0, 1fr) auto"],
      ["gap", "8px"],
      ["padding", "9px 10px"],
      ["border", "1px solid #dfe3e9"],
      ["border-radius", "6px"],
    ]);
    expectDeclarations(css, ".validation-result", [
      ["display", "grid"],
      ["grid-template-columns", "auto auto minmax(0, 1fr)"],
      ["align-items", "center"],
      ["gap", "7px"],
      ["padding", "9px 10px"],
      ["border-radius", "6px"],
    ]);
    expectDeclarations(css, ".validation-result span:last-of-type", [["grid-column", "1 / -1"]]);
    expectDeclarations(css, ".validation-result small", [
      ["grid-column", "1 / -1"],
      ["color", "#6b7280"],
    ]);
    expectDeclarations(css, ".validation-result", [
      ["border-color", "var(--border)"],
      ["background", "var(--surface)"],
    ]);
    expectDeclarations(css, ".validation-result.success", [
      ["border-color", "var(--success)"],
      ["background", "var(--surface-subtle)"],
    ]);
    expectDeclarations(css, ".validation-result.error", [
      ["border-color", "var(--error)"],
      ["background", "var(--surface-subtle)"],
    ]);
  });

  it("keeps dialog checkbox controls compact", async () => {
    const css = await readFile(cssPath, "utf8");

    expectDeclarations(css, '.connection-form input[type="checkbox"]', [
      ["width", "18px"],
      ["min-width", "18px"],
      ["height", "18px"],
      ["flex", "0 0 auto"],
    ]);
    expectDeclarations(css, '.dialog-stack input[type="checkbox"]', [
      ["width", "18px"],
      ["min-width", "18px"],
      ["height", "18px"],
      ["flex", "0 0 auto"],
    ]);
    expectDeclarations(css, ".connection-checks label", [
      ["min-height", "40px"],
      ["padding", "8px 10px"],
      ["border", "1px solid #d8dde5"],
      ["border-radius", "6px"],
      ["background", "#f8fafc"],
    ]);
    expectDeclarations(css, ".connection-checks label", [
      ["border-color", "var(--border-soft)"],
      ["background", "var(--surface-subtle)"],
    ]);
    expectDeclarations(css, ".connection-checks label span", [["min-width", "0"]]);
  });

  it("keeps dialog text fields consistently sized", async () => {
    const css = await readFile(cssPath, "utf8");

    expectDeclarations(css, ".dialog-stack input", [
      ["box-sizing", "border-box"],
      ["min-height", "34px"],
      ["padding", "7px 9px"],
    ]);
    expectDeclarations(css, ".dialog-stack select", [
      ["box-sizing", "border-box"],
      ["min-height", "34px"],
      ["padding", "7px 9px"],
    ]);
    expectDeclarations(css, ".dialog-stack textarea", [
      ["box-sizing", "border-box"],
      ["min-height", "110px"],
      ["padding", "7px 9px"],
    ]);
    expectDeclarations(css, ".dialog-stack ul", [
      ["max-height", "160px"],
      ["margin", "0"],
      ["overflow", "auto"],
      ["padding-left", "20px"],
    ]);
    expectDeclarations(css, ".dialog-stack li", [["overflow-wrap", "anywhere"]]);
  });

  it("keeps selected path lists clipped and themeable", async () => {
    const css = await readFile(cssPath, "utf8");

    expectDeclarations(css, ".selection-list", [
      ["display", "grid"],
      ["min-width", "0"],
      ["gap", "6px"],
      ["padding", "12px 18px 18px"],
      ["border-top", "1px solid #e1e5eb"],
      ["background", "#f8f9fb"],
    ]);
    expectDeclarations(css, ".selection-list div", [
      ["display", "grid"],
      ["min-width", "0"],
      ["grid-template-columns", "auto minmax(0, 1fr) auto"],
      ["align-items", "center"],
      ["gap", "8px"],
      ["padding", "7px 8px"],
      ["border", "1px solid #dfe3e9"],
      ["border-radius", "6px"],
      ["background", "#ffffff"],
    ]);
    expectDeclarations(css, ".selection-list code", [
      ["min-width", "0"],
      ["overflow", "hidden"],
      ["text-overflow", "ellipsis"],
      ["white-space", "nowrap"],
    ]);
    expectDeclarations(css, ".selection-list span", [
      ["color", "#6b7280"],
      ["font-size", "12px"],
    ]);
    expectDeclarations(css, ".selection-list small", [
      ["color", "#6b7280"],
      ["font-size", "12px"],
    ]);
    expectDeclarations(css, ".selection-list", [
      ["border-color", "var(--border)"],
      ["background", "var(--surface-muted)"],
    ]);
    expectDeclarations(css, ".selection-list div", [
      ["border-color", "var(--border)"],
      ["background", "var(--surface)"],
    ]);
    expectDeclarations(css, ".selection-list code", [["color", "var(--text)"]]);
  });

  it("keeps download dialog destination controls aligned", async () => {
    const css = await readFile(cssPath, "utf8");

    expectDeclarations(css, ".download-path-row", [
      ["display", "grid"],
      ["grid-template-columns", "minmax(0, 1fr) auto"],
      ["gap", "8px"],
    ]);
    expectDeclarations(css, ".dialog-stack input", [
      ["width", "100%"],
      ["min-width", "0"],
    ]);
    expectDeclarations(css, ".dialog-actions", [
      ["display", "flex"],
      ["flex-wrap", "wrap"],
      ["gap", "8px"],
    ]);
  });

  it("keeps single-file rename dialogs compact and readable", async () => {
    const css = await readFile(cssPath, "utf8");

    expectDeclarations(css, ".rename-file-dialog", [["gap", "14px"]]);
    expectDeclarations(css, ".rename-file-summary", [
      ["display", "grid"],
      ["grid-template-columns", "max-content minmax(0, 1fr)"],
      ["gap", "6px 12px"],
      ["padding", "10px"],
      ["border", "1px solid #dfe3e9"],
      ["border-radius", "6px"],
    ]);
    expectDeclarations(css, ".rename-file-summary dd", [
      ["min-width", "0"],
      ["margin", "0"],
      ["overflow-wrap", "anywhere"],
    ]);
    expectDeclarations(css, ".rename-file-field", [
      ["display", "grid"],
      ["gap", "6px"],
    ]);
    expectDeclarations(css, ".rename-file-summary", [
      ["border-color", "var(--border)"],
      ["background", "var(--surface)"],
    ]);
  });

  it("keeps the connection dialog structured and responsive", async () => {
    const css = await readFile(cssPath, "utf8");
    const narrowWindow = mediaRule(css, "@media (max-width: 760px)");

    expectDeclarations(css, ".connection-modal", [
      ["width", "min(900px, calc(100vw - 64px))"],
      ["padding", "0"],
    ]);
    expectDeclarations(css, ".connection-field-grid", [
      ["display", "grid"],
      ["grid-template-columns", "repeat(2, minmax(0, 1fr))"],
      ["align-items", "start"],
    ]);
    expectDeclarations(css, ".connection-form .connection-field.span-2", [
      ["grid-column", "1 / -1"],
    ]);
    expectDeclarations(css, ".connection-form input", [["box-sizing", "border-box"]]);
    expectDeclarations(css, ".connection-checks", [
      ["display", "grid"],
      ["grid-template-columns", "repeat(2, minmax(0, 1fr))"],
      ["gap", "10px"],
      ["width", "100%"],
    ]);
    expectDeclarations(css, ".connection-form > .validation-result", [["margin", "14px 28px 0"]]);
    expectDeclarations(css, ".connection-actions", [
      ["position", "sticky"],
      ["bottom", "0"],
      ["justify-content", "flex-end"],
    ]);
    expectDeclarations(css, ".connection-actions", [
      ["border-color", "var(--border-soft)"],
      ["background", "var(--surface)"],
    ]);
    expectDeclarations(narrowWindow, ".connection-field-grid", [
      ["grid-template-columns", "minmax(0, 1fr)"],
    ]);
    expectDeclarations(narrowWindow, ".connection-modal", [
      ["width", "100vw"],
      ["max-height", "100vh"],
      ["border-radius", "0"],
    ]);
    expectDeclarations(narrowWindow, ".connection-form > .validation-result", [
      ["margin-right", "18px"],
      ["margin-left", "18px"],
    ]);
    expectDeclarations(narrowWindow, ".connection-checks", [
      ["grid-template-columns", "minmax(0, 1fr)"],
    ]);
  });

  it("keeps connection dialog sections and footer actions aligned", async () => {
    const css = await readFile(cssPath, "utf8");
    const narrowWindow = mediaRule(css, "@media (max-width: 760px)");

    expectDeclarations(css, ".connection-form-header", [
      ["display", "flex"],
      ["align-items", "flex-start"],
      ["justify-content", "space-between"],
      ["gap", "16px"],
      ["padding", "24px 64px 18px 28px"],
    ]);
    expectDeclarations(css, ".connection-form-status", [
      ["display", "inline-flex"],
      ["height", "28px"],
      ["align-items", "center"],
      ["gap", "7px"],
      ["border-radius", "999px"],
    ]);
    expectDeclarations(css, ".connection-section", [
      ["display", "grid"],
      ["gap", "12px"],
      ["padding", "18px 28px"],
      ["border-bottom", "1px solid #e8ecf2"],
    ]);
    expectDeclarations(css, ".connection-section h3", [
      ["display", "flex"],
      ["align-items", "center"],
      ["gap", "8px"],
      ["font-size", "14px"],
      ["font-weight", "700"],
    ]);
    expectDeclarations(css, ".connection-form label", [
      ["display", "flex"],
      ["align-items", "center"],
      ["justify-content", "flex-start"],
      ["gap", "8px"],
    ]);
    expectDeclarations(css, '.connection-actions button[aria-label="Test connection"]', [
      ["margin-right", "auto"],
    ]);
    expectDeclarations(narrowWindow, ".connection-form-header", [["padding-right", "58px"]]);
    expectDeclarations(narrowWindow, ".connection-section", [
      ["padding-right", "18px"],
      ["padding-left", "18px"],
    ]);
    expectDeclarations(narrowWindow, ".connection-actions", [
      ["padding-right", "18px"],
      ["padding-left", "18px"],
    ]);
  });
});

function expectDeclarations(css: string, selector: string, declarations: [string, string][]): void {
  const blockDeclarations = matchingRuleBlocks(css, selector).flatMap(normalizedDeclarations);
  expect(blockDeclarations.length, `Missing CSS rule: ${selector}`).toBeGreaterThan(0);

  for (const [property, value] of declarations) {
    expect(blockDeclarations, `Missing ${selector} declaration: ${property}: ${value}`).toContain(
      `${property}: ${value}`,
    );
  }
}

function matchingRuleBlocks(css: string, selector: string): string[] {
  const matches: string[] = [];
  let searchStart = 0;
  while (searchStart < css.length) {
    const open = css.indexOf("{", searchStart);
    if (open === -1) {
      break;
    }
    const close = css.indexOf("}", open);
    expect(close, "Unclosed CSS rule").toBeGreaterThan(open);
    const selectorList = css
      .slice(searchStart, open)
      .trim()
      .split(",")
      .map((item) => item.trim());
    if (selectorList.includes(selector)) {
      matches.push(css.slice(open + 1, close));
    }
    searchStart = close + 1;
  }
  return matches;
}

function mediaRule(css: string, query: string): string {
  const index = css.indexOf(`${query} {`);
  expect(index, `Missing CSS media rule: ${query}`).toBeGreaterThanOrEqual(0);
  const start = css.indexOf("{", index);
  let depth = 0;
  for (let cursor = start; cursor < css.length; cursor += 1) {
    if (css[cursor] === "{") {
      depth += 1;
    } else if (css[cursor] === "}") {
      depth -= 1;
      if (depth === 0) {
        return css.slice(start + 1, cursor);
      }
    }
  }
  throw new Error(`Unclosed CSS media rule: ${query}`);
}

function normalizedDeclarations(block: string): string[] {
  return block
    .split(";")
    .map((line) => line.trim().replaceAll(/\s+/gu, " "))
    .filter(Boolean);
}
