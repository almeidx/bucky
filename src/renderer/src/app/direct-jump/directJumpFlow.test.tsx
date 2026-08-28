/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../preload/api.js";
import type {
  AppState,
  BrowseTabState,
  NormalizedError,
  RendererSnapshot,
} from "../../../../shared/types.js";
import {
  connectionId,
  installAppTestHooks,
  makeActiveTabSwitchSnapshot,
  makeState,
  nextTick,
} from "../../test/appTestHarness.js";
import {
  directJumpPrefixResult,
  renderDirectJumpPathInput,
} from "./directJumpStaleFlowTestHelpers.js";

type DirectJumpResult = Awaited<ReturnType<BuckyApi["directJump"]>>;
type ListPrefixResult = Awaited<ReturnType<BuckyApi["listPrefix"]>>;

const configsResult = (): DirectJumpResult => directJumpPrefixResult("configs/", "app.json", 100);
const logsResult = (): DirectJumpResult => directJumpPrefixResult("logs/", "run.log", 32);
const bucketMenuItem = (bucketButton: HTMLElement): HTMLElement =>
  bucketButton.closest('[data-slot="sidebar-menu-item"]') as HTMLElement;

function expectBucketStatus(bucketButton: HTMLElement, status: string): void {
  expect(
    within(bucketMenuItem(bucketButton)).getByLabelText(`Bucket status: ${status}`),
  ).toHaveTextContent(status);
}

describe("direct jump flow", () => {
  installAppTestHooks();

  describe("path resolution", () => {
    it("submits direct S3 path jumps through the path bar", async () => {
      const { api, pathInput, user } = await renderDirectJumpPathInput();

      await user.type(pathInput, "configs/");
      await user.click(screen.getByRole("button", { name: "Go to location" }));

      await waitFor(() =>
        expect(api.directJump).toHaveBeenCalledWith(connectionId, "example-backups", "configs/"),
      );
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({ prefix: "configs/", selectedKeys: [] }),
      );
    });

    it("handles direct path jumps that resolve without listing rows", async () => {
      const directJump = vi.fn(async () => ({
        bucket: "example-backups",
        prefix: "configs/",
        treatedAs: "prefix" as const,
      }));
      const { api, pathInput, user } = await renderDirectJumpPathInput({ api: { directJump } });
      vi.mocked(api.updateTab).mockClear();

      await user.clear(pathInput);
      await user.type(pathInput, "configs/{Enter}");

      await waitFor(() =>
        expect(api.updateTab).toHaveBeenLastCalledWith(
          expect.objectContaining({
            bucket: "example-backups",
            prefix: "configs/",
            selectedKeys: [],
            selectedRowIds: [],
            loaded: true,
          }),
        ),
      );
      expect(screen.queryByText("Path resolved.")).not.toBeInTheDocument();
      expect(screen.getByText("manifest.json")).toBeInTheDocument();
    });

    it("shows a resolving status while direct path jumps are running", async () => {
      const gate = Promise.withResolvers<DirectJumpResult>();
      const directJump = vi.fn(() => gate.promise);
      const { api, pathInput, user } = await renderDirectJumpPathInput({ api: { directJump } });

      await user.type(pathInput, "configs/{Enter}");

      const submitButton = screen.getByRole("button", { name: "Go to location" });
      expect(await screen.findByText("Resolving path.")).toBeInTheDocument();
      expect(submitButton).toHaveAttribute("aria-busy", "true");
      expect(submitButton).toBeEnabled();
      expect(pathInput).toBeEnabled();
      expect(screen.getAllByText("Resolving path.")).toHaveLength(1);

      gate.resolve(configsResult());

      await waitFor(() =>
        expect(api.updateTab).toHaveBeenLastCalledWith(
          expect.objectContaining({ prefix: "configs/" }),
        ),
      );
      expect(await screen.findByText("app.json")).toBeInTheDocument();
      expect(submitButton).not.toHaveAttribute("aria-busy");
    });
  });

  describe("history preservation", () => {
    const restoredHistory = {
      historyBack: [{ connectionId, bucket: "example-backups", prefix: "" }],
      historyForward: [{ connectionId, bucket: "example-backups", prefix: "archive/" }],
    };

    it.each([
      {
        name: "preserves existing history when direct path jumps stay on the current prefix",
        state: { prefix: "configs/", ...restoredHistory } satisfies Partial<BrowseTabState>,
        expectedHistoryBack: restoredHistory.historyBack,
        expectedHistoryForward: restoredHistory.historyForward,
        expectNavigationButton: (button: HTMLElement) => expect(button).toBeEnabled(),
      },
      {
        name: "initializes empty history for same-prefix direct path jumps without restored history",
        state: { prefix: "configs/" } satisfies Partial<BrowseTabState>,
        expectedHistoryBack: [],
        expectedHistoryForward: [],
        expectNavigationButton: (button: HTMLElement) =>
          expect(button).toHaveAttribute("aria-disabled", "true"),
      },
    ])(
      "$name",
      async ({ state, expectedHistoryBack, expectedHistoryForward, expectNavigationButton }) => {
        const directJump = vi.fn(async () => configsResult());
        const { api, pathInput, user } = await renderDirectJumpPathInput({
          state,
          api: { directJump },
          settledRowText: undefined,
        });
        await waitFor(() => expect(api.updateTab).toHaveBeenCalled());
        vi.mocked(api.updateTab).mockClear();

        expect(pathInput).toHaveValue("configs/");
        await user.clear(pathInput);
        await user.type(pathInput, "configs/{Enter}");

        await waitFor(() =>
          expect(directJump).toHaveBeenCalledWith(connectionId, "example-backups", "configs/"),
        );
        await waitFor(() =>
          expect(api.updateTab).toHaveBeenLastCalledWith(
            expect.objectContaining({
              prefix: "configs/",
              historyBack: expectedHistoryBack,
              historyForward: expectedHistoryForward,
              selectedKeys: [],
              loaded: true,
            }),
          ),
        );
        const nextTab = vi.mocked(api.updateTab).mock.lastCall?.[0];
        expect(nextTab?.historyBack).toHaveLength(expectedHistoryBack.length);
        expect(nextTab?.historyForward).toHaveLength(expectedHistoryForward.length);
        for (const label of ["Back", "Forward"]) {
          expectNavigationButton(screen.getByLabelText(label));
        }
        expect(await screen.findByText("app.json")).toBeInTheDocument();
      },
    );
  });

  describe("stale and superseded submissions", () => {
    it("does not apply direct path jumps after active tab changes during resolution", async () => {
      const pathJump = Promise.withResolvers<DirectJumpResult>();
      let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
      const initialState = makeState();
      const switchedSnapshot = makeActiveTabSwitchSnapshot(initialState);
      const directJump = vi.fn<BuckyApi["directJump"]>(() => pathJump.promise);
      const { api, pathInput, user } = await renderDirectJumpPathInput({
        appState: initialState,
        api: {
          directJump,
          onSnapshotChanged: vi.fn<BuckyApi["onSnapshotChanged"]>((callback) => {
            pushSnapshot = callback;
            return () => undefined;
          }),
        },
      });
      vi.mocked(api.updateTab).mockClear();

      await user.type(pathInput, "logs/{Enter}");

      await waitFor(() =>
        expect(directJump).toHaveBeenCalledWith(connectionId, "example-backups", "logs/"),
      );
      await waitFor(() => expect(pushSnapshot).toBeDefined());
      act(() => {
        pushSnapshot?.(switchedSnapshot);
      });
      await act(async () => {
        pathJump.resolve(logsResult());
        await pathJump.promise;
      });

      expect(
        await screen.findByText("Path context changed. Submit the path again to continue."),
      ).toBeInTheDocument();
      expect(api.updateTab).not.toHaveBeenCalled();
      expect(screen.queryByText("run.log")).not.toBeInTheDocument();
    });

    it("does not render direct path rows after active tab changes during persistence", async () => {
      const pathUpdate = Promise.withResolvers<AppState>();
      let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
      const initialState = makeState();
      const switchedSnapshot = makeActiveTabSwitchSnapshot(initialState);
      const directJump = vi.fn(async () => logsResult());
      const { api, pathInput, user } = await renderDirectJumpPathInput({
        appState: initialState,
        api: {
          directJump,
          onSnapshotChanged: vi.fn((callback) => {
            pushSnapshot = callback;
            return () => undefined;
          }),
        },
      });

      await waitFor(() => expect(api.updateTab).toHaveBeenCalled());
      vi.mocked(api.updateTab).mockClear();
      vi.mocked(api.updateTab).mockImplementationOnce(() => pathUpdate.promise);

      await user.type(pathInput, "logs/{Enter}");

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

    it("ignores stale direct path jump responses from older submits", async () => {
      const configsJump = Promise.withResolvers<DirectJumpResult>();
      const logsJump = Promise.withResolvers<DirectJumpResult>();
      const directJump = vi.fn<BuckyApi["directJump"]>((_connection, _bucket, path) => {
        if (path === "configs/") {
          return configsJump.promise;
        }
        if (path === "logs/") {
          return logsJump.promise;
        }
        throw new Error(`Unexpected path ${path}`);
      });
      const { api, pathInput, user } = await renderDirectJumpPathInput({ api: { directJump } });
      vi.mocked(api.updateTab).mockClear();

      await user.type(pathInput, "configs/{Enter}");
      await waitFor(() =>
        expect(directJump).toHaveBeenCalledWith(connectionId, "example-backups", "configs/"),
      );
      await user.clear(pathInput);
      await user.type(pathInput, "logs/{Enter}");

      logsJump.resolve(logsResult());

      expect(await screen.findByText("run.log")).toBeInTheDocument();
      expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("logs/");
      await waitFor(() => expect(api.updateTab).toHaveBeenCalledTimes(1));

      configsJump.resolve(configsResult());
      await Promise.resolve();

      expect(api.updateTab).toHaveBeenCalledTimes(1);
      expect(screen.queryByText("app.json")).not.toBeInTheDocument();
      expect(screen.getByText("run.log")).toBeInTheDocument();
      expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("logs/");
    });

    it("ignores stale prefix refresh responses after a direct path jump", async () => {
      const refreshGate = Promise.withResolvers<ListPrefixResult>();
      const directJump = vi.fn(async () => logsResult());
      const { api, pathInput, user } = await renderDirectJumpPathInput({ api: { directJump } });
      vi.mocked(api.listPrefix).mockClear();
      vi.mocked(api.listPrefix).mockImplementationOnce(() => refreshGate.promise);
      vi.mocked(api.updateTab).mockClear();

      await user.click(screen.getByRole("button", { name: "Refresh objects" }));
      await waitFor(() => expect(api.listPrefix).toHaveBeenCalledTimes(1));
      await user.type(pathInput, "logs/{Enter}");

      expect(await screen.findByText("run.log")).toBeInTheDocument();
      await waitFor(() =>
        expect(api.updateTab).toHaveBeenLastCalledWith(
          expect.objectContaining({ prefix: "logs/" }),
        ),
      );
      refreshGate.resolve({
        bucket: "example-backups",
        prefix: "",
        rows: [
          {
            id: "object:stale-refresh.txt",
            type: "object" as const,
            key: "stale-refresh.txt",
            displayName: "stale-refresh.txt",
            size: 99,
          },
        ],
        isTruncated: false,
        loadedCount: 1,
        statusMessage: "Stale refresh complete.",
      });
      await Promise.resolve();

      expect(screen.queryByText("stale-refresh.txt")).not.toBeInTheDocument();
      expect(screen.getByText("run.log")).toBeInTheDocument();
      expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("logs/");
    });
  });

  describe("failure recovery", () => {
    it("surfaces failed direct path jumps without clearing the current listing", async () => {
      const pathError: NormalizedError = {
        category: "access-denied",
        title: "Permission denied",
        message: "The provider denied direct jump.",
        hint: "Check that the credentials allow this path.",
      };
      const directJump = vi
        .fn()
        .mockRejectedValueOnce(pathError)
        .mockResolvedValueOnce(configsResult());
      const { api, pathInput } = await renderDirectJumpPathInput({ api: { directJump } });
      vi.mocked(api.updateTab).mockClear();

      fireEvent.change(pathInput, { target: { value: "restricted/" } });
      fireEvent.submit(screen.getByRole("form", { name: "Path navigation" }));

      expect(await screen.findAllByText("The provider denied direct jump.")).not.toHaveLength(0);
      expect(screen.getByRole("alert")).toHaveTextContent("The provider denied direct jump.");
      expect(pathInput).toHaveAttribute("aria-invalid", "true");
      expect(pathInput).toHaveValue("restricted/");
      expect(pathInput.closest('[data-slot="field"]')).toHaveAttribute("data-invalid", "true");
      let bucketButton = screen.getByRole("button", { name: "Open bucket example-backups" });
      expect(bucketButton).not.toHaveTextContent("The provider denied direct jump.");
      expectBucketStatus(bucketButton, "error");
      expect(screen.getByText("manifest.json")).toBeInTheDocument();
      expect(api.updateTab).not.toHaveBeenCalled();

      const refreshGate = Promise.withResolvers<ListPrefixResult>();
      vi.mocked(api.listPrefix).mockClear();
      vi.mocked(api.listPrefix).mockImplementationOnce(() => refreshGate.promise);
      fireEvent.click(screen.getByRole("button", { name: "Refresh objects" }));
      await waitFor(() => expect(api.listPrefix).toHaveBeenCalledOnce());
      expect(screen.getByRole("button", { name: "Go to location" })).not.toHaveAttribute(
        "aria-busy",
      );
      expect(screen.queryByText("Resolving path.")).not.toBeInTheDocument();
      expect(screen.getByRole("alert")).toHaveTextContent("The provider denied direct jump.");
      refreshGate.resolve({
        bucket: "example-backups",
        prefix: "",
        rows: [],
        isTruncated: false,
        loadedCount: 0,
        statusMessage: "End of prefix.",
      });
      await act(async () => refreshGate.promise);

      fireEvent.change(pathInput, { target: { value: "configs/" } });
      expect(pathInput).not.toHaveAttribute("aria-invalid");
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
      fireEvent.submit(screen.getByRole("form", { name: "Path navigation" }));

      expect(await screen.findByText("app.json")).toBeInTheDocument();
      expect(pathInput).not.toHaveAttribute("aria-invalid");
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
      bucketButton = screen.getByRole("button", { name: "Open bucket example-backups" });
      expectBucketStatus(bucketButton, "verified");
      expect(
        within(bucketButton).queryByText("The provider denied direct jump."),
      ).not.toBeInTheDocument();
      expect(directJump).toHaveBeenCalledTimes(2);
    });

    it("marks the current bucket errored for malformed S3 path failures", async () => {
      const directJump = vi.fn().mockRejectedValue("provider transport closed");
      const { api, pathInput } = await renderDirectJumpPathInput({ api: { directJump } });
      vi.mocked(api.updateTab).mockClear();

      fireEvent.change(pathInput, { target: { value: "s3:///restricted" } });
      fireEvent.submit(screen.getByRole("form", { name: "Path navigation" }));

      expect(await screen.findByRole("alert")).toHaveTextContent("Path jump failed.");
      expect(pathInput).toHaveValue("s3:///restricted");
      expect(directJump).toHaveBeenCalledWith(connectionId, "example-backups", "s3:///restricted");
      const bucketButton = screen.getByRole("button", { name: "Open bucket example-backups" });
      expectBucketStatus(bucketButton, "error");
      expect(within(bucketButton).queryByText("Path jump failed.")).not.toBeInTheDocument();
      expect(screen.getByText("manifest.json")).toBeInTheDocument();
      expect(api.updateTab).not.toHaveBeenCalled();
    });

    it("surfaces direct path persistence failures without applying resolved rows", async () => {
      const unhandled: unknown[] = [];
      const onUnhandled = (reason: unknown): void => {
        unhandled.push(reason);
      };
      const directJump = vi.fn(async () => logsResult());
      const { api, pathInput, user } = await renderDirectJumpPathInput({ api: { directJump } });
      vi.mocked(api.updateTab).mockClear();
      vi.mocked(api.updateTab).mockRejectedValueOnce(new Error("State store unavailable."));
      process.on("unhandledRejection", onUnhandled);
      try {
        await user.type(pathInput, "logs/{Enter}");

        await waitFor(() =>
          expect(api.updateTab).toHaveBeenLastCalledWith(
            expect.objectContaining({
              prefix: "logs/",
              loaded: true,
            }),
          ),
        );
        expect(screen.getByRole("alert")).toHaveTextContent(
          "Path update failed: State store unavailable.",
        );
        expect(screen.getByText("manifest.json")).toBeInTheDocument();
        expect(screen.queryByText("run.log")).not.toBeInTheDocument();
        await nextTick();
        expect(unhandled).toEqual([]);
      } finally {
        process.off("unhandledRejection", onUnhandled);
      }
    });
  });
});
