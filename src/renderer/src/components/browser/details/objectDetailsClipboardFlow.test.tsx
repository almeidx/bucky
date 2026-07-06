/* @vitest-environment jsdom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { act, screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { RendererSnapshot } from "../../../../../shared/types.js";
import { getInspectorView } from "./objectDetailsFlowTestHelpers.js";
import {
  deferred,
  installAppTestHooks,
  makeActiveTabSwitchSnapshot,
  makeState,
  renderWithMockApi,
} from "../../../test/appTestHarness.js";

describe("object details clipboard flow", () => {
  installAppTestHooks();

  it("surfaces clipboard failures for object identity copy actions", async () => {
    await renderWithMockApi();
    const user = userEvent.setup();
    const writeText = vi.spyOn(navigator.clipboard, "writeText");

    await user.click(await screen.findByText("manifest.json"));

    const inspectorView = getInspectorView();
    expect(await screen.findByRole("heading", { name: "manifest.json" })).toBeInTheDocument();

    writeText.mockRejectedValueOnce(new Error("Clipboard denied."));
    await user.click(inspectorView.getByRole("button", { name: "Copy raw key" }));
    expect(await screen.findByText("Copy raw key failed: Clipboard denied.")).toBeInTheDocument();

    writeText.mockRejectedValueOnce("Clipboard service unavailable.");
    await user.click(inspectorView.getByRole("button", { name: "Copy S3 URI" }));
    expect(
      await screen.findByText("Copy S3 URI failed: Clipboard service unavailable."),
    ).toBeInTheDocument();

    writeText.mockRejectedValueOnce(new Error());
    await user.keyboard("{Control>}a{/Control}");
    await user.click(screen.getByRole("button", { name: "Copy selected keys" }));
    expect(
      await screen.findByText("Copy selected keys failed: Action failed."),
    ).toBeInTheDocument();
  });

  it("does not surface clipboard failures after active tab changes", async () => {
    let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
    const initialState = makeState();
    const switchedSnapshot = makeActiveTabSwitchSnapshot(initialState);
    const copyResult = deferred<void>();
    const user = userEvent.setup();
    const writeText = vi
      .spyOn(navigator.clipboard, "writeText")
      .mockReturnValueOnce(copyResult.promise);
    await renderWithMockApi({
      appState: initialState,
      api: {
        onSnapshotChanged: vi.fn((callback) => {
          pushSnapshot = callback;
          return () => undefined;
        }),
      },
    });

    await user.click(await screen.findByText("manifest.json"));
    const inspectorView = getInspectorView();
    expect(await screen.findByRole("heading", { name: "manifest.json" })).toBeInTheDocument();

    await user.click(inspectorView.getByRole("button", { name: "Copy raw key" }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith("manifest.json"));
    await waitFor(() => expect(pushSnapshot).toBeDefined());
    act(() => {
      pushSnapshot?.(switchedSnapshot);
    });
    await act(async () => {
      copyResult.reject(new Error("Clipboard denied."));
      await copyResult.promise.catch(() => undefined);
    });

    expect(
      await screen.findByText("Copy context changed. Repeat the copy action to continue."),
    ).toBeInTheDocument();
    expect(screen.queryByText("Copy raw key failed: Clipboard denied.")).toBeNull();
  });
});
