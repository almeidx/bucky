/* @vitest-environment happy-dom */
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
    await chooseInspectorAction(user, inspectorView, "Copy raw key");
    expect(await screen.findAllByText("Copy raw key failed: Clipboard denied.")).not.toHaveLength(
      0,
    );

    writeText.mockRejectedValueOnce("Clipboard service unavailable.");
    await chooseInspectorAction(user, inspectorView, "Copy S3 URI");
    expect(
      await screen.findAllByText("Copy S3 URI failed: Clipboard service unavailable."),
    ).not.toHaveLength(0);

    writeText.mockRejectedValueOnce(new Error());
    await user.keyboard("{Control>}a{/Control}");
    await user.click(screen.getByRole("button", { name: "Copy selected keys" }));
    expect(
      await screen.findAllByText("Copy selected keys failed: Action failed."),
    ).not.toHaveLength(0);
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

    await chooseInspectorAction(user, inspectorView, "Copy raw key");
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

async function chooseInspectorAction(
  user: ReturnType<typeof userEvent.setup>,
  inspectorView: ReturnType<typeof getInspectorView>,
  name: string,
): Promise<void> {
  inspectorView.getByRole("button", { name: "More object actions" }).focus();
  await user.keyboard("{ArrowDown}");
  await user.click(screen.getByRole("menuitem", { name }));
}
