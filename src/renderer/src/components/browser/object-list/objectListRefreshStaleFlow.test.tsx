/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { act, screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../../preload/api.js";
import type { RendererSnapshot } from "../../../../../shared/types.js";
import {
  deferred,
  installAppTestHooks,
  makeActiveTabSwitchSnapshot,
  makeState,
  renderWithMockApi,
} from "../../../test/appTestHarness.js";

describe("object list refresh stale flow", () => {
  installAppTestHooks();

  it("ignores manual refresh rows after active tab snapshot changes", async () => {
    type ListPrefixResult = Awaited<ReturnType<BuckyApi["listPrefix"]>>;
    let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
    const refreshGate = deferred<ListPrefixResult>();
    const initialState = makeState();
    const switchedSnapshot = makeActiveTabSwitchSnapshot(initialState);
    const { api } = await renderWithMockApi({
      appState: initialState,
      api: {
        onSnapshotChanged: vi.fn((callback) => {
          pushSnapshot = callback;
          return () => undefined;
        }),
      },
    });
    const user = userEvent.setup();

    await screen.findByText("manifest.json");
    await waitFor(() => expect(api.updateTab).toHaveBeenCalled());
    vi.mocked(api.listPrefix).mockClear();
    vi.mocked(api.listPrefix).mockImplementationOnce(() => refreshGate.promise);
    vi.mocked(api.updateTab).mockClear();

    await user.click(screen.getByRole("button", { name: "Refresh" }));

    await waitFor(() => expect(api.listPrefix).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(pushSnapshot).toBeDefined());
    act(() => {
      pushSnapshot?.(switchedSnapshot);
    });
    await act(async () => {
      refreshGate.resolve({
        bucket: "example-backups",
        prefix: "",
        rows: [
          {
            id: "object:late-refresh.txt",
            type: "object",
            key: "late-refresh.txt",
            displayName: "late-refresh.txt",
            size: 99,
          },
        ],
        isTruncated: false,
        loadedCount: 1,
        statusMessage: "Late refresh complete.",
      });
      await refreshGate.promise;
    });

    expect(
      await screen.findByText("Prefix context changed. Refresh again to continue."),
    ).toBeInTheDocument();
    expect(screen.queryByText("late-refresh.txt")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("archive/");
    expect(api.updateTab).not.toHaveBeenCalled();
  });
});
