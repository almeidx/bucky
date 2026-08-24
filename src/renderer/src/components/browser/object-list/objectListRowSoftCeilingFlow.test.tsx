/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { userEvent, type UserEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../../preload/api.js";
import {
  installAppTestHooks,
  makeActiveTabSwitchSnapshot,
  makeScrollableNearEnd,
  makeState,
  nextTick,
  renderWithMockApi,
} from "../../../test/appTestHarness.js";
import {
  confirmLoadAllRows,
  loadAllObjectRow,
  loadAllResult,
  openLoadAllRowsDialog,
  type ListPrefixResult,
} from "./objectListPrefixLoadAllFlowTestHelpers.js";
import {
  directJumpToLargePartialPrefix,
  enterRowSoftCeiling,
  openLargePartialPrefix,
  type SetRowSoftCeiling,
} from "./objectListRowSoftCeilingFlowTestHelpers.js";
import { captureUnhandledRejections } from "./objectListSelectionPersistenceFlowTestHelpers.js";

installAppTestHooks();

const softCeilingReachedMessage = "Loaded 2 rows; row soft ceiling reached.";

type GuardRun = {
  api: BuckyApi;
  listPrefix: ReturnType<typeof vi.fn<BuckyApi["listPrefix"]>>;
  user: UserEvent;
};

function twoRowPartialPage(): ListPrefixResult {
  return loadAllResult({
    rows: [loadAllObjectRow("a.log", 1), loadAllObjectRow("b.log", 2)],
    continuationToken: "page-2",
    isTruncated: true,
    statusMessage: "Loaded first page.",
  });
}

async function startLoadAllAtCeiling(): Promise<GuardRun> {
  const listPrefix = vi.fn<BuckyApi["listPrefix"]>(async (request) => {
    if (request.continuationToken) {
      return loadAllResult({
        rows: [loadAllObjectRow("d.bin", 4), loadAllObjectRow("e.bin", 5)],
        continuationToken: "page-3",
        isTruncated: true,
        loadedCount: 5,
        statusMessage: "Loaded second page.",
      });
    }
    return loadAllResult({
      rows: [
        loadAllObjectRow("a.bin", 1),
        loadAllObjectRow("b.bin", 2),
        loadAllObjectRow("c.bin", 3),
      ],
      continuationToken: "page-2",
      isTruncated: true,
      statusMessage: "Loaded first page.",
    });
  });
  const { api } = await renderWithMockApi({
    config: { rowSoftCeiling: 4 },
    api: { listPrefix },
  });
  const user = userEvent.setup();

  await screen.findByText("a.bin");
  await confirmLoadAllRows(user, await openLoadAllRowsDialog(user));
  await screen.findByText("Row Soft Ceiling");
  return { api, listPrefix, user };
}

const softCeilingEntryPoints = [
  {
    entryPoint: "direct jump",
    listPrefixCalls: 1,
    presentTexts: [
      softCeilingReachedMessage,
      "2 rows are loaded and more rows are available. Continuing may use substantial memory.",
      "a.log",
      "b.log",
      "More available",
    ],
    absentTexts: [],
    start: async (): Promise<GuardRun> => {
      const { api } = await renderWithMockApi({
        config: { rowSoftCeiling: 2 },
        api: { directJump: directJumpToLargePartialPrefix() },
      });
      const user = userEvent.setup();
      await openLargePartialPrefix(user);
      return { api, listPrefix: vi.mocked(api.listPrefix), user };
    },
  },
  {
    entryPoint: "manual refresh",
    listPrefixCalls: 2,
    presentTexts: [softCeilingReachedMessage, "a.log", "b.log", "More available"],
    absentTexts: ["initial.log"],
    start: async (): Promise<GuardRun> => {
      const listPrefix = vi
        .fn<BuckyApi["listPrefix"]>()
        .mockResolvedValueOnce(
          loadAllResult({ rows: [loadAllObjectRow("initial.log", 1)], loadedCount: 1 }),
        )
        .mockResolvedValueOnce(twoRowPartialPage());
      const { api } = await renderWithMockApi({
        config: { rowSoftCeiling: 2 },
        api: { listPrefix },
      });
      const user = userEvent.setup();

      await screen.findByText("initial.log");
      await user.click(screen.getByRole("button", { name: "Refresh objects" }));
      await screen.findByText("Row Soft Ceiling");
      return { api, listPrefix, user };
    },
  },
  {
    entryPoint: "next-page prefetch",
    listPrefixCalls: 2,
    presentTexts: ["second-page.log", softCeilingReachedMessage, "More available", "Limit reached"],
    absentTexts: [],
    start: async (): Promise<GuardRun> => {
      const nextPage = Promise.withResolvers<ListPrefixResult>();
      const listPrefix = vi.fn<BuckyApi["listPrefix"]>(async (request) => {
        if (request.continuationToken) {
          return nextPage.promise;
        }
        return loadAllResult({
          rows: [loadAllObjectRow("first-page.log", 1)],
          continuationToken: "page-2",
          isTruncated: true,
          statusMessage: "Loaded first page.",
        });
      });
      const { api } = await renderWithMockApi({
        config: { rowSoftCeiling: 2 },
        api: { listPrefix },
      });
      const user = userEvent.setup();

      await screen.findByText("first-page.log");
      fireEvent.scroll(makeScrollableNearEnd(screen.getByLabelText("Object list")));
      await vi.waitUntil(() => listPrefix.mock.calls.length >= 2);

      await act(async () => {
        nextPage.resolve(
          loadAllResult({
            rows: [loadAllObjectRow("second-page.log", 2)],
            continuationToken: "page-3",
            isTruncated: true,
            loadedCount: 2,
            statusMessage: "Loaded second page.",
          }),
        );
        await nextPage.promise;
      });
      await screen.findByText("Row Soft Ceiling");
      return { api, listPrefix, user };
    },
  },
] as const;

describe("object list row soft-ceiling guard", () => {
  it.each(softCeilingEntryPoints)(
    "shows the row soft-ceiling guard when $entryPoint reaches the ceiling",
    async ({ absentTexts, listPrefixCalls, presentTexts, start }) => {
      const { api, listPrefix } = await start();

      expect(screen.getByRole("dialog", { name: "Row Soft Ceiling" })).toBeInTheDocument();
      for (const text of presentTexts) {
        expect(screen.getByText(text)).toBeInTheDocument();
      }
      for (const text of absentTexts) {
        expect(screen.queryByText(text)).not.toBeInTheDocument();
      }
      expect(listPrefix).toHaveBeenCalledTimes(listPrefixCalls);
      expect(api.setRowSoftCeiling).not.toHaveBeenCalled();
    },
  );

  it("stops load-all at the row soft ceiling until the user raises it", async () => {
    const { api, listPrefix, user } = await startLoadAllAtCeiling();

    expect(screen.getByText("Row Soft Ceiling")).toBeInTheDocument();
    expect(listPrefix).toHaveBeenCalledTimes(2);
    expect(listPrefix).toHaveBeenLastCalledWith(
      expect.objectContaining({ continuationToken: "page-2" }),
    );

    await enterRowSoftCeiling(user, "6000");
    await user.click(screen.getByRole("button", { name: "Raise ceiling" }));

    expect(api.setRowSoftCeiling).toHaveBeenCalledWith(6000);
  });

  it("blocks automatic next-page prefetch at the row soft ceiling", async () => {
    const listPrefix = vi.fn<BuckyApi["listPrefix"]>(async () => twoRowPartialPage());
    await renderWithMockApi({
      config: { rowSoftCeiling: 2 },
      api: { listPrefix },
    });
    const user = userEvent.setup();

    await screen.findByText("a.log");
    expect(await screen.findByText("Row Soft Ceiling")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Stop" }));
    expect(screen.queryByText("Row Soft Ceiling")).not.toBeInTheDocument();
    listPrefix.mockClear();

    fireEvent.scroll(makeScrollableNearEnd(screen.getByLabelText("Object list")));

    expect(await screen.findByText("Row Soft Ceiling")).toBeInTheDocument();
    expect(listPrefix).not.toHaveBeenCalled();
    expect(screen.getByText("More available")).toBeInTheDocument();
    expect(screen.getByText("Limit reached")).toBeInTheDocument();
  });

  it("does not start load-all when the current rows are already at the soft ceiling", async () => {
    const listPrefix = vi.fn<BuckyApi["listPrefix"]>(async () =>
      loadAllResult({
        rows: [loadAllObjectRow("a.bin", 1), loadAllObjectRow("b.bin", 2)],
        continuationToken: "page-2",
        isTruncated: true,
        statusMessage: "Loaded first page.",
      }),
    );
    await renderWithMockApi({
      config: { rowSoftCeiling: 2 },
      api: { listPrefix },
    });
    const user = userEvent.setup();

    await screen.findByText("a.bin");
    expect(await screen.findByText("Row Soft Ceiling")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Stop" }));
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Row Soft Ceiling" })).not.toBeInTheDocument(),
    );
    listPrefix.mockClear();

    await confirmLoadAllRows(user, await openLoadAllRowsDialog(user));

    expect(await screen.findByText("Row Soft Ceiling")).toBeInTheDocument();
    expect(screen.getByText(softCeilingReachedMessage)).toBeInTheDocument();
    expect(listPrefix).not.toHaveBeenCalled();
    expect(screen.getByText("More available")).toBeInTheDocument();
  });
});

describe("object list row soft-ceiling prompt", () => {
  it("requires a higher row soft ceiling before enabling persistence", async () => {
    const { api } = await renderWithMockApi({
      config: { rowSoftCeiling: 2 },
      api: { directJump: directJumpToLargePartialPrefix() },
    });
    const user = userEvent.setup();

    await openLargePartialPrefix(user);
    await enterRowSoftCeiling(user, "2");

    expect(screen.getByRole("button", { name: "Raise ceiling" })).toBeDisabled();

    await enterRowSoftCeiling(user, "6000");

    expect(screen.getByRole("button", { name: "Raise ceiling" })).toBeEnabled();
    expect(api.setRowSoftCeiling).not.toHaveBeenCalled();
  });
});

describe("object list row soft-ceiling persistence", () => {
  it("keeps the row soft-ceiling dialog open when persistence fails", async () => {
    const { api } = await renderWithMockApi({
      config: { rowSoftCeiling: 2 },
      api: {
        directJump: directJumpToLargePartialPrefix(),
        setRowSoftCeiling: vi.fn<SetRowSoftCeiling>(async () => {
          throw new Error("Config store unavailable.");
        }),
      },
    });
    const user = userEvent.setup();
    const rejections = captureUnhandledRejections();
    try {
      await openLargePartialPrefix(user);

      await enterRowSoftCeiling(user, "6000");
      await user.click(screen.getByRole("button", { name: "Raise ceiling" }));

      await waitFor(() => expect(api.setRowSoftCeiling).toHaveBeenCalledWith(6000));
      await waitFor(() =>
        expect(
          screen.getAllByText("Row soft ceiling save failed: Config store unavailable.").length,
        ).toBeGreaterThan(0),
      );
      expect(screen.getByRole("dialog", { name: "Row Soft Ceiling" })).toBeInTheDocument();
      expect(screen.getByLabelText("New row ceiling")).toHaveValue(6000);
      await nextTick();
      expect(rejections.unhandled).toEqual([]);
    } finally {
      rejections.stop();
    }
  });

  it("does not restore stale active tabs after row soft-ceiling persistence", async () => {
    const staleSnapshot = makeActiveTabSwitchSnapshot(makeState());
    staleSnapshot.config.rowSoftCeiling = 6000;
    const { api } = await renderWithMockApi({
      config: { rowSoftCeiling: 2 },
      api: {
        directJump: directJumpToLargePartialPrefix(),
        setRowSoftCeiling: vi.fn<SetRowSoftCeiling>(async () => staleSnapshot),
      },
    });
    const user = userEvent.setup();

    await openLargePartialPrefix(user);

    await enterRowSoftCeiling(user, "6000");
    await user.click(screen.getByRole("button", { name: "Raise ceiling" }));

    await waitFor(() => expect(api.setRowSoftCeiling).toHaveBeenCalledWith(6000));
    expect(screen.queryByRole("dialog", { name: "Row Soft Ceiling" })).not.toBeInTheDocument();
    expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("logs/");
  });
});
