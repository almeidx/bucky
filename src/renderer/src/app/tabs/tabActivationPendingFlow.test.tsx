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
import {
  bucketObjectListPrefix,
  bucketObjectPrefixResult,
  dbSnapshotsTab,
  type ListPrefixResult,
} from "./tabActivationFlowTestHelpers.js";

describe("tab activation pending flow", () => {
  installAppTestHooks();

  it("keeps the current tab stable while persistence is pending, then clears stale rows", async () => {
    const activation = deferred<AppState>();
    const activatedPrefix = deferred<ListPrefixResult>();
    const targetTab = dbSnapshotsTab();
    const state = makeState();
    const activeTab = state.tabs[0]!;
    state.tabs = [activeTab, targetTab];
    const listPrefix = bucketObjectListPrefix();
    listPrefix.mockImplementation(async (request) =>
      request.bucket === targetTab.bucket
        ? activatedPrefix.promise
        : bucketObjectPrefixResult(request),
    );
    const { api } = await renderWithMockApi({ appState: state, api: { listPrefix } });
    const user = userEvent.setup();

    expect(await screen.findByText("example-backups.txt")).toBeInTheDocument();
    await waitFor(() => expect(api.updateTab).toHaveBeenCalled());
    vi.mocked(api.updateTab).mockClear();
    vi.mocked(api.updateTab).mockImplementationOnce(() => activation.promise);

    const currentTrigger = screen.getByRole("tab", {
      name: "Activate tab s3://example-backups/",
    });
    const targetTrigger = screen.getByRole("tab", {
      name: "Activate tab s3://db-snapshots/nightly/",
    });
    await user.click(targetTrigger);

    expect(targetTrigger).toHaveFocus();
    expect(targetTrigger).toHaveAttribute("aria-busy", "true");
    expect(targetTrigger).toHaveAttribute("aria-selected", "false");
    expect(currentTrigger).toHaveAttribute("aria-selected", "true");
    expect(screen.getByText("example-backups.txt")).toBeInTheDocument();

    await act(async () => {
      activation.resolve({ ...state, activeTabId: targetTab.id });
      await activation.promise;
    });

    await waitFor(() => expect(targetTrigger).toHaveAttribute("aria-selected", "true"));
    expect(targetTrigger).toHaveAttribute("aria-busy", "true");
    expect(targetTrigger).toHaveFocus();
    expect(screen.queryByText("example-backups.txt")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Browser status")).toHaveTextContent("Loading items");
    expect(screen.getByLabelText("Browser status")).not.toHaveTextContent("5 items");
    expect(screen.queryByText("Filtering all 5 rows")).not.toBeInTheDocument();
    expect(screen.getByText("0 / 0")).toBeInTheDocument();

    await act(async () => {
      activatedPrefix.resolve(
        bucketObjectPrefixResult({
          connectionId: targetTab.connectionId!,
          bucket: targetTab.bucket!,
          prefix: targetTab.prefix,
          requestId: "tab-activation",
        }),
      );
      await activatedPrefix.promise;
    });

    expect(await screen.findByText("db-snapshots.txt")).toBeInTheDocument();
    await waitFor(() => expect(targetTrigger).not.toHaveAttribute("aria-busy"));
    expect(targetTrigger).toHaveFocus();
  });
});
