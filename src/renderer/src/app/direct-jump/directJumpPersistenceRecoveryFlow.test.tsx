/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { act, screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { AppState, RendererSnapshot } from "../../../../shared/types.js";
import {
  connectionId,
  deferred,
  installAppTestHooks,
  makeActiveTabSwitchSnapshot,
  makeState,
  nextTick,
  renderWithMockApi,
} from "../../test/appTestHarness.js";

describe("direct jump persistence recovery flow", () => {
  installAppTestHooks();

  it("does not render direct path rows after active tab changes during persistence", async () => {
    const pathUpdate = deferred<AppState>();
    let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
    const initialState = makeState();
    const switchedSnapshot = makeActiveTabSwitchSnapshot(initialState);
    const directJump = vi.fn(async () => ({
      bucket: "example-backups",
      prefix: "logs/",
      treatedAs: "prefix" as const,
      rows: {
        bucket: "example-backups",
        prefix: "logs/",
        rows: [
          {
            id: "object:logs/run.log",
            type: "object" as const,
            key: "logs/run.log",
            displayName: "run.log",
            size: 32,
          },
        ],
        isTruncated: false,
        loadedCount: 1,
        statusMessage: "End of prefix.",
      },
    }));
    const { api } = await renderWithMockApi({
      appState: initialState,
      api: {
        directJump,
        onSnapshotChanged: vi.fn((callback) => {
          pushSnapshot = callback;
          return () => undefined;
        }),
      },
    });
    const user = userEvent.setup();

    await screen.findByText("manifest.json");
    await waitFor(() => expect(api.updateTab).toHaveBeenCalled());
    vi.mocked(api.updateTab).mockClear();
    vi.mocked(api.updateTab).mockImplementationOnce(() => pathUpdate.promise);

    await user.type(screen.getByLabelText("Path or S3 URI"), "logs/{Enter}");

    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({ prefix: "logs/", loaded: true }),
      ),
    );
    await waitFor(() => expect(pushSnapshot).toBeDefined());
    act(() => {
      pushSnapshot?.(switchedSnapshot);
    });
    await act(async () => {
      pathUpdate.resolve({
        ...initialState,
        tabs: [
          {
            ...initialState.tabs[0]!,
            prefix: "logs/",
            loaded: true,
            selectedKeys: [],
            selectedRowIds: [],
            historyBack: [
              {
                connectionId,
                bucket: "example-backups",
                prefix: "",
              },
            ],
            historyForward: [],
          },
        ],
      });
      await pathUpdate.promise;
    });

    expect(
      await screen.findByText("Path context changed. Submit the path again to continue."),
    ).toBeInTheDocument();
    expect(screen.queryByText("run.log")).not.toBeInTheDocument();
  });

  it("surfaces direct path persistence failures without applying resolved rows", async () => {
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown): void => {
      unhandled.push(reason);
    };
    const directJump = vi.fn(async () => ({
      bucket: "example-backups",
      prefix: "logs/",
      treatedAs: "prefix" as const,
      rows: {
        bucket: "example-backups",
        prefix: "logs/",
        rows: [
          {
            id: "object:logs/run.log",
            type: "object" as const,
            key: "logs/run.log",
            displayName: "run.log",
            size: 32,
          },
        ],
        isTruncated: false,
        loadedCount: 1,
        statusMessage: "End of prefix.",
      },
    }));
    const { api } = await renderWithMockApi({ api: { directJump } });
    const user = userEvent.setup();
    await screen.findByText("manifest.json");
    vi.mocked(api.updateTab).mockClear();
    vi.mocked(api.updateTab).mockRejectedValueOnce(new Error("State store unavailable."));
    process.on("unhandledRejection", onUnhandled);
    try {
      await user.type(screen.getByLabelText("Path or S3 URI"), "logs/{Enter}");

      await waitFor(() =>
        expect(api.updateTab).toHaveBeenLastCalledWith(
          expect.objectContaining({
            prefix: "logs/",
            loaded: true,
          }),
        ),
      );
      expect(
        screen.getAllByText("Path update failed: State store unavailable.").length,
      ).toBeGreaterThan(0);
      expect(screen.getByText("manifest.json")).toBeInTheDocument();
      expect(screen.queryByText("run.log")).not.toBeInTheDocument();
      await nextTick();
      expect(unhandled).toEqual([]);
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });
});
