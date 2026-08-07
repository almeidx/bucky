/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import {
  connectionId,
  installAppTestHooks,
  nextTick,
  renderWithMockApi,
  tabId,
} from "../../test/appTestHarness.js";
import {
  bucketObjectListPrefix,
  stateWithDbSnapshotsTab,
} from "./workspaceTabCloseFlowTestHelpers.js";

describe("workspace tab close auxiliary-click flow", () => {
  installAppTestHooks();

  it("closes tabs from middle click on the tab strip", async () => {
    const listPrefix = bucketObjectListPrefix();
    const { api } = await renderWithMockApi({
      appState: stateWithDbSnapshotsTab(),
      api: { listPrefix },
    });

    const activeTabButton = await screen.findByRole("tab", {
      name: "Activate tab s3://example-backups/",
    });
    fireEvent(activeTabButton, new MouseEvent("auxclick", { bubbles: true, button: 2 }));
    await nextTick();
    expect(api.closeTab).not.toHaveBeenCalled();

    fireEvent(activeTabButton, new MouseEvent("auxclick", { bubbles: true, button: 1 }));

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
});
