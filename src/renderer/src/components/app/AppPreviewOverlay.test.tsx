/* @vitest-environment jsdom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { resetObjectDetails, setPreview } from "../../state/objectDetailsStore.js";
import { resetRequestLifecycle, setPreviewRequest } from "../../state/requestLifecycleStore.js";
import { previewResult } from "../preview/previewOverlayModelTestFixtures.js";
import { AppPreviewOverlay } from "./AppPreviewOverlay.js";

describe("AppPreviewOverlay", () => {
  afterEach(() => {
    cleanup();
    resetObjectDetails();
    resetRequestLifecycle();
  });

  it("renders nothing without preview state", () => {
    render(<AppPreviewOverlay {...previewActions()} />);

    expect(screen.queryByRole("dialog", { name: "Object preview" })).not.toBeInTheDocument();
  });

  it("subscribes to object preview state and wraps download actions", () => {
    const actions = previewActions();
    setPreview(previewResult({ kind: "unsupported", text: undefined, title: "archive.bin" }));

    render(<AppPreviewOverlay {...actions} />);

    expect(screen.getByRole("dialog", { name: "Object preview" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "archive.bin" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Download object" }));

    expect(actions.requestDownload).toHaveBeenCalledOnce();
  });

  it("subscribes to pending preview request state", () => {
    setPreviewRequest({ canceling: false, key: "logs/app.log", requestId: "preview-1" });

    render(<AppPreviewOverlay {...previewActions()} />);

    expect(screen.getByRole("dialog", { name: "Object preview" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "logs/app.log" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Cancel preview" })).toBeEnabled();
  });
});

function previewActions(): Parameters<typeof AppPreviewOverlay>[0] {
  return {
    onCancel: vi.fn<() => void>(),
    onClose: vi.fn<() => void>(),
    requestDownload: vi.fn<() => void>(),
  };
}
