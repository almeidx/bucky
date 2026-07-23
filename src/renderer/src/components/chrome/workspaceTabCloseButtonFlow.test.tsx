/* @vitest-environment jsdom */
import "@testing-library/jest-dom/vitest";
import { screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { installAppTestHooks, renderWithMockApi } from "../../test/appTestHarness.js";
import { stateWithDbSnapshotsTab } from "./workspaceTabCloseFlowTestHelpers.js";

describe("workspace tab close button flow", () => {
  installAppTestHooks();

  it("shows close controls on tabs and closes inactive tabs directly", async () => {
    const state = stateWithDbSnapshotsTab({ prefix: "daily/" });
    const inactiveTab = state.tabs[1]!;
    const { api } = await renderWithMockApi({ appState: state });
    const user = userEvent.setup();

    expect(
      await screen.findByRole("button", { name: "Close tab s3://example-backups/" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Close tab s3://db-snapshots/daily/" }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Close tab s3://db-snapshots/daily/" }));

    await waitFor(() => expect(api.closeTab).toHaveBeenCalledWith(inactiveTab.id));
    expect(
      screen.queryByRole("button", { name: "Close tab s3://db-snapshots/daily/" }),
    ).not.toBeInTheDocument();
    expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("");
  });
});
