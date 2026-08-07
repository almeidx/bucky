/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { act, screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { AppState, RendererSnapshot } from "../../../../../shared/types.js";
import {
  connectionId,
  deferred,
  installAppTestHooks,
  makeActiveTabSwitchSnapshot,
  renderWithMockApi,
} from "../../../test/appTestHarness.js";
import {
  historyBackState,
  historyListPrefix,
} from "./browserHistoryNavigationPersistenceFlowTestHelpers.js";

describe("browser toolbar history stale persistence flow", () => {
  installAppTestHooks();

  it("does not surface toolbar Back persistence failures after active tab changes", async () => {
    let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
    const navigationUpdate = deferred<AppState>();
    const initialState = historyBackState();
    const switchedSnapshot = makeActiveTabSwitchSnapshot(initialState);
    const listPrefix = historyListPrefix();
    const { api } = await renderWithMockApi({
      appState: initialState,
      api: {
        listPrefix,
        onSnapshotChanged: vi.fn((callback) => {
          pushSnapshot = callback;
          return () => undefined;
        }),
      },
    });
    const user = userEvent.setup();
    await screen.findByText("item.json");
    await waitFor(() => expect(pushSnapshot).toBeDefined());
    vi.mocked(api.updateTab).mockClear();
    listPrefix.mockClear();
    vi.mocked(api.updateTab).mockImplementationOnce(() => navigationUpdate.promise);

    await user.click(screen.getByLabelText("Back"));

    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({
          prefix: "",
          loaded: false,
          sort: undefined,
          selectedKeys: [],
          selectedRowIds: [],
          historyBack: [],
          historyForward: [
            expect.objectContaining({
              connectionId,
              bucket: "example-backups",
              prefix: "configs/",
            }),
          ],
        }),
      ),
    );
    act(() => {
      pushSnapshot?.(switchedSnapshot);
    });
    await act(async () => {
      navigationUpdate.reject(new Error("State store unavailable."));
      await navigationUpdate.promise.catch(() => undefined);
    });

    expect(
      await screen.findByText("Navigation context changed. Repeat the navigation to continue."),
    ).toBeInTheDocument();
    expect(
      screen.queryByText("Navigation update failed: State store unavailable."),
    ).not.toBeInTheDocument();
    expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("archive/");
    expect(screen.queryByText("root-item.json")).not.toBeInTheDocument();
    expect(listPrefix).not.toHaveBeenCalled();
  });
});
