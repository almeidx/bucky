/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../../preload/api.js";
import type { RendererSnapshot } from "../../../../../shared/types.js";
import {
  deferred,
  installAppTestHooks,
  makeActiveTabSwitchSnapshot,
  makeScrollableNearEnd,
  makeState,
  renderWithMockApi,
} from "../../../test/appTestHarness.js";

describe("object list next-page stale flow", () => {
  installAppTestHooks();

  it("ignores next-page prefetch rows after active tab snapshot changes", async () => {
    type ListPrefixResult = Awaited<ReturnType<BuckyApi["listPrefix"]>>;
    let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
    const nextPage = deferred<ListPrefixResult>();
    const initialState = makeState();
    const switchedSnapshot = makeActiveTabSwitchSnapshot(initialState);
    const listPrefix = vi.fn(async (request: Parameters<BuckyApi["listPrefix"]>[0]) => {
      if (request.continuationToken) {
        return nextPage.promise;
      }
      return {
        bucket: "example-backups",
        prefix: "",
        rows: [
          {
            id: "object:first-page.log",
            type: "object" as const,
            key: "first-page.log",
            displayName: "first-page.log",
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

    await screen.findByText("first-page.log");
    const objectList = screen.getByLabelText("Object list");
    const objectListScroll = makeScrollableNearEnd(objectList);
    fireEvent.scroll(objectListScroll);

    await waitFor(() => expect(listPrefix).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(pushSnapshot).toBeDefined());
    act(() => {
      pushSnapshot?.(switchedSnapshot);
    });
    await act(async () => {
      nextPage.resolve({
        bucket: "example-backups",
        prefix: "",
        rows: [
          {
            id: "object:late-next-page.log",
            type: "object",
            key: "late-next-page.log",
            displayName: "late-next-page.log",
            size: 2,
          },
        ],
        isTruncated: false,
        loadedCount: 2,
        statusMessage: "End of prefix.",
      });
      await nextPage.promise;
    });

    expect(
      await screen.findByText("Prefix context changed. Refresh again to continue."),
    ).toBeInTheDocument();
    expect(screen.queryByText("late-next-page.log")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("archive/");
  });
});
