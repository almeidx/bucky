/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { AppState, RendererSnapshot } from "../../../../../shared/types.js";
import {
  deferred,
  installAppTestHooks,
  makeActiveTabSwitchSnapshot,
  makeState,
  renderWithMockApi,
} from "../../../test/appTestHarness.js";

describe("object list selection stale persistence flow", () => {
  installAppTestHooks();

  it("does not load object details after active tab changes during row selection persistence", async () => {
    let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
    const selectionUpdate = deferred<AppState>();
    const initialState = makeState();
    const switchedSnapshot = makeActiveTabSwitchSnapshot(initialState);
    const { api } = await renderWithMockApi({
      appState: initialState,
      api: {
        onSnapshotChanged: vi.fn((callback) => {
          pushSnapshot = callback;
          return () => undefined;
        }),
      },
    });

    await screen.findByText("manifest.json");
    vi.mocked(api.updateTab).mockClear();
    vi.mocked(api.headObject).mockClear();
    vi.mocked(api.updateTab).mockImplementationOnce(() => selectionUpdate.promise);

    fireEvent.click(screen.getByText("manifest.json"));

    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({
          selectedKeys: ["manifest.json"],
          selectedRowIds: ["object:manifest.json"],
        }),
      ),
    );
    expect(api.updateTab).toHaveBeenCalledOnce();
    await waitFor(() => expect(pushSnapshot).toBeDefined());
    act(() => {
      pushSnapshot?.(switchedSnapshot);
    });
    await act(async () => {
      selectionUpdate.resolve(
        makeState({
          selectedKeys: ["manifest.json"],
          selectedRowIds: ["object:manifest.json"],
        }),
      );
      await selectionUpdate.promise;
    });

    expect(
      await screen.findByText("View state changed. Repeat the action to continue."),
    ).toBeInTheDocument();
    expect(api.updateTab).toHaveBeenCalledTimes(1);
    expect(api.headObject).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("archive/");
  });
});
