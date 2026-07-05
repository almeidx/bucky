/* @vitest-environment jsdom */
import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { resetAppUi, setDraggingUpload } from "../../state/appUiStore.js";
import { renderWorkspace } from "./workspaceFlowTestRender.js";

describe("workspace upload drag state", () => {
  afterEach(() => {
    cleanup();
    resetAppUi();
  });

  it("applies browser drag styling from app UI store state", () => {
    setDraggingUpload(true);

    renderWorkspace();

    expect(document.querySelector(".browser-panel")).toHaveClass("upload-dragging");
  });
});
