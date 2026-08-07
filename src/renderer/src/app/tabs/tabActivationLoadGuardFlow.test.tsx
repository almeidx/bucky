/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { act, screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { AppState, RendererSnapshot } from "../../../../shared/types.js";
import {
  connectionId,
  deferred,
  installAppTestHooks,
  makeSnapshot,
  makeState,
  renderWithMockApi,
} from "../../test/appTestHarness.js";
import {
  bucketObjectPrefixResult,
  dbSnapshotsTab,
  logsTab,
  type ListPrefixRequest,
  type ListPrefixResult,
} from "./tabActivationFlowTestHelpers.js";

describe("tab activation load guard flow", () => {
  installAppTestHooks();

  it("does not render activated tab rows after active tab changes during activation load", async () => {
    let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
    const activatedPrefix = deferred<ListPrefixResult>();
    const secondTab = dbSnapshotsTab();
    const thirdTab = logsTab();
    const listPrefix = vi.fn(async (request: ListPrefixRequest) => {
      if (request.bucket === "db-snapshots") {
        return activatedPrefix.promise;
      }
      return bucketObjectPrefixResult(request);
    });
    const state = makeState();
    const active = state.tabs[0]!;
    state.tabs = [active, secondTab];
    const switchedState: AppState = {
      ...state,
      activeTabId: thirdTab.id,
      tabs: [active, secondTab, thirdTab],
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
    listPrefix.mockClear();

    await user.click(screen.getByLabelText("Activate tab s3://db-snapshots/nightly/"));

    await waitFor(() =>
      expect(listPrefix).toHaveBeenLastCalledWith(
        expect.objectContaining({
          connectionId,
          bucket: "db-snapshots",
          prefix: "nightly/",
        }),
      ),
    );
    await waitFor(() => expect(pushSnapshot).toBeDefined());
    act(() => {
      pushSnapshot?.(makeSnapshot(switchedState));
    });
    await act(async () => {
      activatedPrefix.resolve({
        bucket: "db-snapshots",
        prefix: "nightly/",
        rows: [
          {
            id: "object:nightly/db.sql",
            type: "object",
            key: "nightly/db.sql",
            displayName: "db.sql",
            size: 2048,
          },
        ],
        isTruncated: false,
        loadedCount: 1,
        statusMessage: "End of prefix.",
      });
      await activatedPrefix.promise;
    });

    expect(
      (await screen.findAllByText("Tab activation changed. Select the tab again to load it."))
        .length,
    ).toBeGreaterThan(0);
    expect(screen.queryByText("db.sql")).not.toBeInTheDocument();
    expect(api.updateTab).toHaveBeenCalledTimes(1);
  });
});
