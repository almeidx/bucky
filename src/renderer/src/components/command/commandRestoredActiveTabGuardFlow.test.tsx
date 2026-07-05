/* @vitest-environment jsdom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { fireEvent, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { NativeMenuCommand, TabId } from "../../../../shared/types.js";
import {
  emitNativeMenuCommand,
  installAppTestHooks,
  makeState,
  renderWithMockApi,
} from "../../test/appTestHarness.js";

describe("command restored active tab guard flow", () => {
  installAppTestHooks();

  it("ignores browse native menu commands when restored active tab state is missing", async () => {
    const restoredState = makeState();
    restoredState.activeTabId = "tab_missing" as TabId;
    const { api } = await renderWithMockApi({ appState: restoredState });
    const writeText = vi.spyOn(navigator.clipboard, "writeText");
    await screen.findByLabelText("Select connection AWS");
    vi.mocked(api.updateTab).mockClear();
    vi.mocked(api.closeTab).mockClear();
    vi.mocked(api.listPrefix).mockClear();
    vi.mocked(api.startDownload).mockClear();

    for (const command of [
      "close-tab",
      "download",
      "copy-key",
      "copy-uri",
      "select-all",
      "refresh",
      "back",
      "forward",
      "up",
    ] satisfies NativeMenuCommand[]) {
      await emitNativeMenuCommand(api, command);
    }

    await emitNativeMenuCommand(api, "focus-path");

    expect(screen.getByRole("textbox", { name: "Path or S3 URI" })).toHaveFocus();
    expect(api.closeTab).not.toHaveBeenCalled();
    expect(api.updateTab).not.toHaveBeenCalled();
    expect(api.listPrefix).not.toHaveBeenCalled();
    expect(api.startDownload).not.toHaveBeenCalled();
    expect(writeText).not.toHaveBeenCalled();
  });

  it("ignores object-list keyboard shortcuts when restored active tab state is missing", async () => {
    const restoredState = makeState();
    restoredState.activeTabId = "tab_missing" as TabId;
    const { api } = await renderWithMockApi({ appState: restoredState });
    await screen.findByLabelText("Select connection AWS");
    const objectList = screen.getByLabelText("Object list");
    objectList.focus();
    vi.mocked(api.updateTab).mockClear();
    vi.mocked(api.headObject).mockClear();
    vi.mocked(api.preview).mockClear();

    fireEvent.keyDown(objectList, { key: "Escape" });
    fireEvent.keyDown(objectList, { key: " " });

    expect(api.updateTab).not.toHaveBeenCalled();
    expect(api.headObject).not.toHaveBeenCalled();
    expect(api.preview).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Browser status")).toHaveTextContent("No selection");
    expect(screen.queryByRole("dialog", { name: "Object preview" })).not.toBeInTheDocument();
  });
});
