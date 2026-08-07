/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { afterEach, describe, expect, it } from "vitest";
import { captureInspectorFocusHandoff } from "./inspectorFocusHandoff.js";

describe("inspector focus handoff", () => {
  afterEach(() => {
    document.body.replaceChildren();
  });

  it("captures inspector focus and restores it to the object grid", () => {
    const inspector = document.createElement("aside");
    inspector.className = "inspector";
    const inspectorAction = document.createElement("button");
    inspector.append(inspectorAction);
    const tableBoundary = document.createElement("div");
    const objectGrid = document.createElement("table");
    objectGrid.setAttribute("role", "grid");
    objectGrid.tabIndex = 0;
    tableBoundary.append(objectGrid);
    document.body.append(inspector, tableBoundary);
    inspectorAction.focus();

    const restoreFocus = captureInspectorFocusHandoff({ current: tableBoundary });
    restoreFocus?.();

    expect(restoreFocus).toBeTypeOf("function");
    expect(objectGrid).toHaveFocus();
  });

  it("does not capture focus owned by another surface", () => {
    const toolbarAction = document.createElement("button");
    document.body.append(toolbarAction);
    toolbarAction.focus();

    expect(captureInspectorFocusHandoff({ current: null })).toBeUndefined();
  });

  it("does not steal focus when the user moves to another surface during persistence", () => {
    const inspector = document.createElement("aside");
    inspector.className = "inspector";
    const inspectorAction = document.createElement("button");
    inspector.append(inspectorAction);
    const toolbarAction = document.createElement("button");
    const tableBoundary = document.createElement("div");
    const objectGrid = document.createElement("table");
    objectGrid.setAttribute("role", "grid");
    objectGrid.tabIndex = 0;
    tableBoundary.append(objectGrid);
    document.body.append(inspector, toolbarAction, tableBoundary);
    inspectorAction.focus();
    const restoreFocus = captureInspectorFocusHandoff({ current: tableBoundary });

    toolbarAction.focus();
    restoreFocus?.();

    expect(toolbarAction).toHaveFocus();
  });
});
