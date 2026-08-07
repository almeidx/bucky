/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { act, screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { RendererSnapshot } from "../../../../../shared/types.js";
import {
  deferred,
  installAppTestHooks,
  makeActiveTabSwitchSnapshot,
  renderWithMockApi,
} from "../../../test/appTestHarness.js";
import {
  parentNavigationResult,
  parentNavigationState,
  type ListPrefix,
  type ListPrefixResult,
} from "./browserNavigationFlowTestHelpers.js";

describe("browser parent navigation stale load flow", () => {
  installAppTestHooks();

  it("does not render parent prefix rows after active tab changes during navigation load", async () => {
    let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
    const parentPrefix = deferred<ListPrefixResult>();
    const listPrefix = vi.fn<ListPrefix>(async (request) => {
      if (request.prefix === "configs/") {
        return parentPrefix.promise;
      }
      return parentNavigationResult(request);
    });
    const state = parentNavigationState("configs/database/database-item.json");
    const switchedSnapshot = makeActiveTabSwitchSnapshot(state);
    const { api } = await renderWithMockApi({
      appState: state,
      api: {
        listPrefix,
        onSnapshotChanged: vi.fn((callback) => {
          pushSnapshot = callback;
          return () => undefined;
        }),
      },
    });
    const user = userEvent.setup();
    await waitFor(() =>
      expect(listPrefix).toHaveBeenCalledWith(
        expect.objectContaining({ prefix: "configs/database/" }),
      ),
    );
    await waitFor(() => expect(api.updateTab).toHaveBeenCalled());
    vi.mocked(api.updateTab).mockClear();
    listPrefix.mockClear();

    await user.click(screen.getByLabelText("Up"));

    await waitFor(() =>
      expect(listPrefix).toHaveBeenLastCalledWith(expect.objectContaining({ prefix: "configs/" })),
    );
    await waitFor(() => expect(pushSnapshot).toBeDefined());
    vi.mocked(api.updateTab).mockClear();
    act(() => {
      pushSnapshot?.(switchedSnapshot);
    });
    await act(async () => {
      parentPrefix.resolve({
        bucket: "example-backups",
        prefix: "configs/",
        rows: [
          {
            id: "object:configs/parent-item.json",
            type: "object",
            key: "configs/parent-item.json",
            displayName: "parent-item.json",
            size: 256,
          },
        ],
        isTruncated: false,
        loadedCount: 1,
        statusMessage: "End of prefix.",
      });
      await parentPrefix.promise;
    });

    expect(
      await screen.findByText("Navigation context changed. Repeat the navigation to continue."),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("archive/");
    expect(screen.queryByText("parent-item.json")).not.toBeInTheDocument();
    expect(api.updateTab).not.toHaveBeenCalled();
  });
});
