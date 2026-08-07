/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import {
  getObjectTableScrollElement,
  installAppTestHooks,
  renderWithMockApi,
} from "../../test/appTestHarness.js";
import { noConnectionShellTab, stateWithRestoredTabs } from "./tabActivationFlowTestHelpers.js";

describe("tab activation no-connection shell flow", () => {
  installAppTestHooks();

  it("focuses a restored no-connection shell without bucket or prefix calls", async () => {
    const shellTab = noConnectionShellTab();
    const { state } = stateWithRestoredTabs(shellTab);
    const { api } = await renderWithMockApi({ appState: state });
    const user = userEvent.setup();

    expect(await screen.findByText("manifest.json")).toBeInTheDocument();
    expect(screen.getByLabelText("Open bucket example-backups")).toBeInTheDocument();
    await waitFor(() => expect(api.updateTab).toHaveBeenCalled());
    vi.mocked(api.updateTab).mockClear();
    vi.mocked(api.listBuckets).mockClear();
    vi.mocked(api.listPrefix).mockClear();

    await user.click(screen.getByLabelText("Activate tab New tab"));

    await waitFor(() => expect(api.updateTab).toHaveBeenCalledWith(shellTab));
    const objectList = screen.getByLabelText("Object list");
    expect(within(objectList).queryByText("manifest.json")).not.toBeInTheDocument();
    expect(
      within(getObjectTableScrollElement(objectList)).getByText("Choose a connection."),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("");
    expect(screen.queryByLabelText("Open bucket example-backups")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Refresh to load" })).not.toBeInTheDocument();
    expect(api.listBuckets).not.toHaveBeenCalled();
    expect(api.listPrefix).not.toHaveBeenCalled();
  });
});
