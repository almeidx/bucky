/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { act, screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { AppState, RendererSnapshot } from "../../../../shared/types.js";
import {
  deferred,
  installAppTestHooks,
  makeSnapshot,
  makeState,
  renderWithMockApi,
} from "../../test/appTestHarness.js";
import { bucketObjectListPrefix, dbSnapshotsTab, logsTab } from "./tabActivationFlowTestHelpers.js";

describe("tab activation stale source flow", () => {
  installAppTestHooks();

  it("does not load activated tabs after active tab changes during activation", async () => {
    let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
    const tabActivation = deferred<AppState>();
    const secondTab = dbSnapshotsTab();
    const thirdTab = logsTab();
    const listPrefix = bucketObjectListPrefix();
    const state = makeState();
    const active = state.tabs[0]!;
    state.tabs = [active, secondTab];
    const switchedState: AppState = {
      ...state,
      activeTabId: thirdTab.id,
      tabs: [active, secondTab, thirdTab],
    };
    const activatedState: AppState = {
      ...state,
      activeTabId: secondTab.id,
    };
    const { api } = await renderWithMockApi({
      appState: state,
      api: {
        listPrefix,
        onSnapshotChanged: vi.fn((callback) => {
          pushSnapshot = callback;
          return () => undefined;
        }),
      },
    });
    const user = userEvent.setup();

    expect(await screen.findByText("example-backups.txt")).toBeInTheDocument();
    await waitFor(() => expect(api.updateTab).toHaveBeenCalled());
    vi.mocked(api.updateTab).mockClear();
    vi.mocked(api.updateTab).mockImplementationOnce(() => tabActivation.promise);
    listPrefix.mockClear();

    await user.click(screen.getByLabelText("Activate tab s3://db-snapshots/nightly/"));

    await waitFor(() => expect(api.updateTab).toHaveBeenLastCalledWith(secondTab));
    await waitFor(() => expect(pushSnapshot).toBeDefined());
    act(() => {
      pushSnapshot?.(makeSnapshot(switchedState));
    });
    await act(async () => {
      tabActivation.resolve(activatedState);
      await tabActivation.promise;
    });

    expect(
      await screen.findByText("Tab activation changed. Select the tab again to load it."),
    ).toBeInTheDocument();
    expect(listPrefix).not.toHaveBeenCalled();
    expect(screen.queryByText("db-snapshots.txt")).not.toBeInTheDocument();
  });
});
