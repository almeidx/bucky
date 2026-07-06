/* @vitest-environment jsdom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { act, screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../../preload/api.js";
import type { RendererSnapshot } from "../../../../../shared/types.js";
import {
  installAppTestHooks,
  makeActiveTabSwitchSnapshot,
  makeState,
  renderWithMockApi,
} from "../../../test/appTestHarness.js";

describe("object list prefix load-all stale dialog integration", () => {
  installAppTestHooks();

  it("does not start load-all from stale dialogs after active tab changes", async () => {
    let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
    const initialState = makeState();
    const switchedSnapshot = makeActiveTabSwitchSnapshot(initialState);
    const listPrefix = vi.fn(async (request: Parameters<BuckyApi["listPrefix"]>[0]) => {
      if (request.continuationToken) {
        return {
          bucket: "example-backups",
          prefix: "",
          rows: [
            {
              id: "object:z-final.bin",
              type: "object" as const,
              key: "z-final.bin",
              displayName: "z-final.bin",
              size: 10,
            },
          ],
          isTruncated: false,
          loadedCount: 2,
          statusMessage: "End of prefix.",
        };
      }
      return {
        bucket: "example-backups",
        prefix: "",
        rows: [
          {
            id: "object:a.bin",
            type: "object" as const,
            key: "a.bin",
            displayName: "a.bin",
            size: 1,
          },
        ],
        continuationToken: "page-2",
        isTruncated: true,
        loadedCount: 1,
        statusMessage: "Loaded first page.",
      };
    });
    await renderWithMockApi({
      appState: initialState,
      api: {
        listPrefix,
        onSnapshotChanged: vi.fn((callback) => {
          pushSnapshot = callback;
          return () => undefined;
        }),
      },
    });
    const user = userEvent.setup();

    await screen.findByText("a.bin");
    await user.click(screen.getByRole("button", { name: "Load all rows" }));
    const dialog = await screen.findByRole("dialog", { name: "Load All Rows dialog" });
    listPrefix.mockClear();

    await waitFor(() => expect(pushSnapshot).toBeDefined());
    act(() => {
      pushSnapshot?.(switchedSnapshot);
    });
    await user.click(within(dialog).getByRole("button", { name: "Load all rows" }));

    expect(
      await screen.findByText(
        "Load all context changed. Open the load-all action again to continue.",
      ),
    ).toBeInTheDocument();
    expect(listPrefix).not.toHaveBeenCalled();
    expect(screen.queryByText("z-final.bin")).not.toBeInTheDocument();
  });
});
