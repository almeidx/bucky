import { describe, expect, it, vi } from "vitest";
import { connection, snapshot, tab } from "./startupPrefixStateTestHelpers.js";
import { createHarness } from "./startupPrefixRunnerTestHarness.js";
import { listResult, row, stateWithTab } from "./startupPrefixRunnerTestFixtures.js";
import type { StartupPrefixRunnerDependencies } from "./startupPrefixRunner.js";

describe("startup prefix load success", () => {
  it("loads the startup prefix, persists tab state, and opens the soft-ceiling dialog", async () => {
    const harness = createHarness({
      isRowSoftCeilingReached: () => true,
      listResult: listResult({
        rows: [row("logs/a.txt"), row("logs/b.txt")],
        isTruncated: true,
      }),
    });

    await harness.run();

    expect(harness.dependencies.isRowSoftCeilingReached).toHaveBeenCalledWith(2, true, 1000);
    expect(harness.objectPage).toMatchObject({
      rows: [row("logs/a.txt"), row("logs/b.txt")],
      loading: false,
      status: "Loaded 2 rows; row soft ceiling reached.",
      fullyLoaded: false,
    });
    expect(harness.openRowSoftCeilingDialog).toHaveBeenCalledWith(2, 1000);
    expect(harness.api.updateTab).toHaveBeenCalledWith({
      ...harness.active,
      loaded: true,
      selectedKeys: [],
      selectedRowIds: [],
    });
    expect(harness.applyTabState).toHaveBeenCalledWith(harness.persistedState);
    expect(harness.finishPageListRequest).toHaveBeenCalledWith(harness.cancelState);
  });

  it("restores valid selection and prunes rows no longer returned by the provider", async () => {
    const harness = createHarness({
      active: tab({
        selectedKeys: ["logs/report.txt", "logs/missing.txt"],
        selectedRowIds: ["object:logs/report.txt", "object:logs/missing.txt"],
      }),
    });

    await harness.run();

    expect(harness.api.updateTab).toHaveBeenCalledWith({
      ...harness.active,
      loaded: true,
      selectedKeys: ["logs/report.txt"],
      selectedRowIds: ["object:logs/report.txt"],
    });
  });

  it("records stale status after the list result when the active tab changed", async () => {
    const harness = createHarness();
    harness.latestActiveTab.mockReturnValue(tab({ prefix: "archive/" }));

    await harness.run();

    expect(harness.objectPage).toMatchObject({
      loading: false,
      status: "Tab activation changed. Select the tab again to load it.",
    });
    expect(harness.api.updateTab).not.toHaveBeenCalled();
    expect(harness.applyTabState).not.toHaveBeenCalled();
    expect(harness.finishPageListRequest).toHaveBeenCalledOnce();
  });

  it("exits quietly for superseded list results while finishing the request", async () => {
    const harness = createHarness({
      isCurrentPageListRequest: () => false,
    });

    await harness.run();

    expect(harness.objectPage.status).toBe("Loading prefix.");
    expect(harness.api.updateTab).not.toHaveBeenCalled();
    expect(harness.setCanceledPageList).not.toHaveBeenCalled();
    expect(harness.applyTabState).not.toHaveBeenCalled();
    expect(harness.finishPageListRequest).toHaveBeenCalledWith(harness.cancelState);
  });

  it("exits after refreshing page state when the request is superseded before persistence", async () => {
    let requestChecks = 0;
    const harness = createHarness({
      isCurrentPageListRequest: () => {
        requestChecks += 1;
        return requestChecks === 1;
      },
    });

    await harness.run();

    expect(harness.objectPage).toMatchObject({
      rows: [{ key: "logs/report.txt" }],
      loading: false,
      status: "End of prefix.",
      fullyLoaded: true,
    });
    expect(harness.api.updateTab).not.toHaveBeenCalled();
    expect(harness.applyTabState).not.toHaveBeenCalled();
    expect(harness.finishPageListRequest).toHaveBeenCalledWith(harness.cancelState);
  });

  it("records stale status after tab persistence when the active tab changed", async () => {
    const harness = createHarness();
    harness.latestActiveTab
      .mockReturnValueOnce(harness.active)
      .mockReturnValueOnce(tab({ prefix: "archive/" }));

    await harness.run();

    expect(harness.api.updateTab).toHaveBeenCalledOnce();
    expect(harness.objectPage.status).toBe(
      "Tab activation changed. Select the tab again to load it.",
    );
    expect(harness.applyTabState).not.toHaveBeenCalled();
    expect(harness.finishPageListRequest).toHaveBeenCalledOnce();
  });

  it("records stale status when persisted tab state no longer matches the startup source", async () => {
    const next = snapshot([connection()]);
    const stalePersistedState = stateWithTab(next, tab({ prefix: "archive/" }));
    const harness = createHarness({
      next,
      updateTab: vi.fn<StartupPrefixRunnerDependencies["api"]["updateTab"]>(
        async () => stalePersistedState,
      ),
    });

    await harness.run();

    expect(harness.api.updateTab).toHaveBeenCalledOnce();
    expect(harness.latestActiveTab).toHaveReturnedWith(harness.active);
    expect(harness.objectPage.status).toBe(
      "Tab activation changed. Select the tab again to load it.",
    );
    expect(harness.applyTabState).not.toHaveBeenCalled();
    expect(harness.finishPageListRequest).toHaveBeenCalledOnce();
  });

  it("surfaces startup tab persistence failures without applying state", async () => {
    const harness = createHarness({
      updateTab: vi.fn<StartupPrefixRunnerDependencies["api"]["updateTab"]>(async () => {
        throw new Error("State store unavailable.");
      }),
    });

    await harness.run();

    expect(harness.objectPage).toMatchObject({
      loading: false,
      status: "Prefix state update failed: State store unavailable.",
    });
    expect(harness.applyTabState).not.toHaveBeenCalled();
    expect(harness.finishPageListRequest).toHaveBeenCalledOnce();
  });

  it("preserves cancellation state for canceled list successes", async () => {
    const harness = createHarness({
      cancelState: { canceled: true, kind: "refresh", requestId: "request-1" },
    });

    await harness.run();

    expect(harness.setCanceledPageList).toHaveBeenCalledWith(harness.cancelState);
    expect(harness.api.updateTab).not.toHaveBeenCalled();
    expect(harness.finishPageListRequest).toHaveBeenCalledOnce();
  });
});
