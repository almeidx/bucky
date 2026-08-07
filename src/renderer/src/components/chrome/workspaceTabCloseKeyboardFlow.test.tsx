/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { act, screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../preload/api.js";
import type { AppState } from "../../../../shared/types.js";
import {
  connectionId,
  deferred,
  installAppTestHooks,
  renderWithMockApi,
  tabId,
} from "../../test/appTestHarness.js";
import {
  bucketObjectListPrefix,
  stateWithDbSnapshotsTab,
} from "./workspaceTabCloseFlowTestHelpers.js";

type CloseTab = BuckyApi["closeTab"];

describe("workspace tab close keyboard flow", () => {
  installAppTestHooks();

  it("closes the active tab from the keyboard and loads the next tab", async () => {
    const listPrefix = bucketObjectListPrefix();
    const { api } = await renderWithMockApi({
      appState: stateWithDbSnapshotsTab(),
      api: { listPrefix },
    });
    const user = userEvent.setup();

    expect(await screen.findByText("example-backups.txt")).toBeInTheDocument();
    await user.keyboard("{Control>}w{/Control}");

    await waitFor(() => expect(api.closeTab).toHaveBeenCalledWith(tabId));
    await waitFor(() =>
      expect(api.listPrefix).toHaveBeenLastCalledWith(
        expect.objectContaining({
          connectionId,
          bucket: "db-snapshots",
          prefix: "",
        }),
      ),
    );
    expect(await screen.findByText("db-snapshots.txt")).toBeInTheDocument();
  });

  it("coalesces repeated keyboard close commands while persistence is pending", async () => {
    const closeRequest = deferred<AppState>();
    const state = stateWithDbSnapshotsTab();
    const activeTab = state.tabs[0]!;
    const successor = state.tabs[1]!;
    const { api } = await renderWithMockApi({
      appState: state,
      api: { closeTab: vi.fn<CloseTab>(() => closeRequest.promise) },
    });
    const user = userEvent.setup();

    await user.keyboard("{Control>}w{/Control}");
    await user.keyboard("{Control>}w{/Control}");
    await waitFor(() => expect(api.closeTab).toHaveBeenCalledWith(activeTab.id));
    expect(api.closeTab).toHaveBeenCalledOnce();

    await act(async () => {
      closeRequest.resolve({
        ...state,
        activeTabId: successor.id,
        tabs: [successor],
      });
      await closeRequest.promise;
    });

    expect(
      await screen.findByRole("tab", { name: "Activate tab s3://db-snapshots/" }),
    ).toHaveAttribute("aria-selected", "true");
  });
});
