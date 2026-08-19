/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { act, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { AppState, RendererSnapshot } from "../../../../shared/types.js";
import {
  deferred,
  installAppTestHooks,
  makeActiveTabSwitchSnapshot,
  makeState,
} from "../../test/appTestHarness.js";
import {
  bucketWelcomeListPrefix,
  renderBucketSelectionReady,
  selectableBuckets,
} from "./bucketSelectionFlowTestHelpers.js";

describe("bucket selection stale flow", () => {
  installAppTestHooks();

  it("does not load selected buckets after active tab changes during selection", async () => {
    let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
    const bucketSelection = deferred<AppState>();
    const initialState = makeState();
    const switchedSnapshot = makeActiveTabSwitchSnapshot(initialState);
    const listPrefix = bucketWelcomeListPrefix();
    const { api, user } = await renderBucketSelectionReady({
      appState: initialState,
      api: {
        listBuckets: vi.fn(async () => selectableBuckets("example-backups", "logs")),
        listPrefix,
        onSnapshotChanged: vi.fn((callback) => {
          pushSnapshot = callback;
          return () => undefined;
        }),
      },
    });

    expect(await screen.findByLabelText("Open bucket logs")).toBeInTheDocument();
    await waitFor(() => expect(api.updateTab).toHaveBeenCalled());
    vi.mocked(api.updateTab).mockClear();
    vi.mocked(api.updateTab).mockImplementationOnce(() => bucketSelection.promise);
    listPrefix.mockClear();

    await user.click(screen.getByLabelText("Open bucket logs"));

    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(expect.objectContaining({ bucket: "logs" })),
    );
    await waitFor(() => expect(pushSnapshot).toBeDefined());
    act(() => {
      pushSnapshot?.(switchedSnapshot);
    });
    await act(async () => {
      bucketSelection.resolve(switchedSnapshot.state);
      await bucketSelection.promise;
    });

    expect(screen.getByLabelText("Browser status")).toHaveTextContent(
      "Bucket selection changed. Select the bucket again to open it.",
    );
    expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("archive/");
    expect(listPrefix).not.toHaveBeenCalled();
    expect(screen.queryByText("logs-welcome.txt")).not.toBeInTheDocument();
  });
});
