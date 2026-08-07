/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { connectionId, installAppTestHooks, renderWithMockApi } from "../../test/appTestHarness.js";
import {
  dbSnapshotsTab,
  objectPrefixResult,
  stateWithRestoredTabs,
  type ListPrefix,
} from "./tabActivationFlowTestHelpers.js";

describe("tab activation restored bucket flow", () => {
  installAppTestHooks();

  it("loads a restored background tab when it is focused", async () => {
    const secondTab = dbSnapshotsTab();
    const listPrefix = vi.fn<ListPrefix>(async (request) => {
      if (request.bucket === "db-snapshots") {
        return objectPrefixResult({
          bucket: "db-snapshots",
          prefix: "nightly/",
          key: "nightly/db.sql",
          displayName: "db.sql",
          size: 2048,
        });
      }
      return objectPrefixResult({
        bucket: "example-backups",
        prefix: "",
        key: "manifest.json",
        displayName: "manifest.json",
        size: 3481,
      });
    });
    const { state } = stateWithRestoredTabs(secondTab);
    const { api } = await renderWithMockApi({ appState: state, api: { listPrefix } });
    const user = userEvent.setup();

    expect(await screen.findByText("manifest.json")).toBeInTheDocument();
    await waitFor(() => expect(api.updateTab).toHaveBeenCalled());
    vi.mocked(api.updateTab).mockClear();
    listPrefix.mockClear();

    await user.click(screen.getByLabelText("Activate tab s3://db-snapshots/nightly/"));

    await waitFor(() => expect(api.updateTab).toHaveBeenCalledWith(secondTab));
    await waitFor(() =>
      expect(listPrefix).toHaveBeenLastCalledWith(
        expect.objectContaining({
          connectionId,
          bucket: "db-snapshots",
          prefix: "nightly/",
        }),
      ),
    );
    expect(listPrefix).toHaveBeenCalledTimes(1);
    expect(await screen.findByText("db.sql")).toBeInTheDocument();
    expect(screen.queryByText("manifest.json")).not.toBeInTheDocument();
    expect(
      screen.getByRole("tab", { name: "Activate tab s3://db-snapshots/nightly/" }),
    ).toHaveAttribute("aria-selected", "true");
  });
});
