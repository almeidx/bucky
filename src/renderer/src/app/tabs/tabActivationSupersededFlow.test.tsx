/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { act, screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { AppState } from "../../../../shared/types.js";
import {
  deferred,
  installAppTestHooks,
  makeState,
  renderWithMockApi,
} from "../../test/appTestHarness.js";
import { bucketObjectListPrefix, dbSnapshotsTab, logsTab } from "./tabActivationFlowTestHelpers.js";

describe("tab activation superseded flow", () => {
  installAppTestHooks();

  it("ignores older tab activation responses after a newer activation starts", async () => {
    const firstActivation = deferred<AppState>();
    const secondTab = dbSnapshotsTab();
    const thirdTab = logsTab();
    const listPrefix = bucketObjectListPrefix();
    const state = makeState();
    const active = state.tabs[0]!;
    state.tabs = [active, secondTab, thirdTab];
    const firstActivatedState: AppState = {
      ...state,
      activeTabId: secondTab.id,
    };
    const { api } = await renderWithMockApi({ appState: state, api: { listPrefix } });
    const user = userEvent.setup();

    expect(await screen.findByText("example-backups.txt")).toBeInTheDocument();
    vi.mocked(api.updateTab).mockClear();
    listPrefix.mockClear();
    vi.mocked(api.updateTab).mockImplementationOnce(() => firstActivation.promise);

    await user.click(screen.getByLabelText("Activate tab s3://db-snapshots/nightly/"));
    await waitFor(() => expect(api.updateTab).toHaveBeenLastCalledWith(secondTab));

    await user.click(screen.getByLabelText("Activate tab s3://logs/archive/"));
    await waitFor(() => expect(api.updateTab).toHaveBeenCalledWith(thirdTab));
    await waitFor(() =>
      expect(listPrefix).toHaveBeenCalledWith(
        expect.objectContaining({
          bucket: "logs",
          prefix: "archive/",
        }),
      ),
    );
    expect(await screen.findByText("logs.txt")).toBeInTheDocument();

    await act(async () => {
      firstActivation.resolve(firstActivatedState);
      await firstActivation.promise;
    });

    expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("archive/");
    expect(screen.getByText("logs.txt")).toBeInTheDocument();
    expect(screen.queryByText("db-snapshots.txt")).not.toBeInTheDocument();
    expect(listPrefix).not.toHaveBeenCalledWith(
      expect.objectContaining({
        bucket: "db-snapshots",
      }),
    );
  });

  it("ignores an older activation failure after a newer activation succeeds", async () => {
    const firstActivation = deferred<AppState>();
    const secondTab = dbSnapshotsTab();
    const thirdTab = logsTab();
    const listPrefix = bucketObjectListPrefix();
    const state = makeState();
    const active = state.tabs[0]!;
    state.tabs = [active, secondTab, thirdTab];
    const { api } = await renderWithMockApi({ appState: state, api: { listPrefix } });
    const user = userEvent.setup();

    expect(await screen.findByText("example-backups.txt")).toBeInTheDocument();
    vi.mocked(api.updateTab).mockClear();
    listPrefix.mockClear();
    vi.mocked(api.updateTab).mockImplementationOnce(() => firstActivation.promise);

    await user.click(screen.getByLabelText("Activate tab s3://db-snapshots/nightly/"));
    await waitFor(() => expect(api.updateTab).toHaveBeenLastCalledWith(secondTab));
    await user.click(screen.getByLabelText("Activate tab s3://logs/archive/"));
    expect(await screen.findByText("logs.txt")).toBeInTheDocument();

    await act(async () => {
      firstActivation.reject(new Error("Older persistence failed."));
      await firstActivation.promise.catch(() => undefined);
    });

    expect(screen.getByText("logs.txt")).toBeInTheDocument();
    expect(
      screen.queryByText("Activate tab failed: Older persistence failed."),
    ).not.toBeInTheDocument();
    expect(screen.getByLabelText("Browser status")).toHaveTextContent("End of prefix.");
  });
});
