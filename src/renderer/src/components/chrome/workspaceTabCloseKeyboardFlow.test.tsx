/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import {
  connectionId,
  installAppTestHooks,
  renderWithMockApi,
  tabId,
} from "../../test/appTestHarness.js";
import {
  bucketObjectListPrefix,
  stateWithDbSnapshotsTab,
} from "./workspaceTabCloseFlowTestHelpers.js";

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
});
