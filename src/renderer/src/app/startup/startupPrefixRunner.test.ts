import { describe, expect, it, vi } from "vitest";
import {
  connection,
  connectionId,
  regionError,
  snapshot,
  tab,
} from "./startupPrefixStateTestHelpers.js";
import { createHarness, deferredPersistence } from "./startupPrefixRunnerTestHarness.js";
import { listResult, row, stateWithTab } from "./startupPrefixRunnerTestFixtures.js";
import type { StartupPrefixRunnerDependencies } from "./startupPrefixRunner.js";

const STALE_ACTIVATION_STATUS = "Tab activation changed. Select the tab again to load it.";

function otherTab() {
  return tab({ prefix: "archive/" });
}

describe("startupPrefixRunner", () => {
  describe("request lifecycle", () => {
    it("does nothing for active tabs without a connection and bucket", async () => {
      const harness = createHarness({
        active: tab({ bucket: undefined, connectionId: undefined }),
      });

      await harness.run();

      expect(harness.beginPageListRequest).not.toHaveBeenCalled();
      expect(harness.api.listPrefix).not.toHaveBeenCalled();
      expect(harness.finishPageListRequest).not.toHaveBeenCalled();
      expect(harness.objectPage.status).toBe("Ready.");
    });

    it("starts and finishes a refresh request around the startup list call", async () => {
      const harness = createHarness();

      await harness.run();

      expect(harness.beginPageListRequest).toHaveBeenCalledWith("refresh", {
        allowRefreshSupersession: true,
      });
      expect(harness.api.listPrefix).toHaveBeenCalledWith({
        connectionId,
        bucket: "example-backups",
        prefix: "logs/",
        requestId: "request-1",
      });
      expect(harness.finishPageListRequest).toHaveBeenCalledWith(harness.cancelState);
    });
  });

  describe("successful loads", () => {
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
  });

  describe("failed loads", () => {
    it("falls back to refresh-to-load and opens region adoption dialogs on list failure", async () => {
      const harness = createHarness({ listError: regionError });

      await harness.run();

      expect(harness.setDialog).toHaveBeenCalledWith({
        kind: "region-mismatch",
        connectionId,
        bucket: "example-backups",
        currentRegion: "us-east-1",
        correctRegion: "eu-west-1",
        retryTab: harness.active,
      });
      expect(harness.objectPage).toMatchObject({
        loading: false,
        status: "Refresh to load.",
      });
      expect(harness.finishPageListRequest).toHaveBeenCalledOnce();
    });
  });

  describe("guards shared by list successes and failures", () => {
    const outcomes = [
      { outcome: "successes", listError: undefined },
      { outcome: "failures", listError: regionError },
    ];

    it.each(outcomes)(
      "exits quietly for superseded list $outcome while finishing the request",
      async ({ listError }) => {
        const harness = createHarness({
          isCurrentPageListRequest: () => false,
          listError,
        });

        await harness.run();

        expect(harness.objectPage.status).toBe("Loading prefix.");
        expect(harness.api.updateTab).not.toHaveBeenCalled();
        expect(harness.setDialog).not.toHaveBeenCalled();
        expect(harness.setCanceledPageList).not.toHaveBeenCalled();
        expect(harness.applyTabState).not.toHaveBeenCalled();
        expect(harness.finishPageListRequest).toHaveBeenCalledWith(harness.cancelState);
      },
    );

    it.each(outcomes)(
      "records stale status for list $outcome after the active tab changed",
      async ({ listError }) => {
        const harness = createHarness({ listError });
        harness.latestActiveTab.mockReturnValue(otherTab());

        await harness.run();

        expect(harness.objectPage).toMatchObject({
          loading: false,
          status: STALE_ACTIVATION_STATUS,
        });
        expect(harness.api.updateTab).not.toHaveBeenCalled();
        expect(harness.setDialog).not.toHaveBeenCalled();
        expect(harness.setCanceledPageList).not.toHaveBeenCalled();
        expect(harness.applyTabState).not.toHaveBeenCalled();
        expect(harness.finishPageListRequest).toHaveBeenCalledOnce();
      },
    );

    it.each([
      { outcome: "successes", listError: undefined },
      { outcome: "failures", listError: new Error("Provider aborted.") },
    ])("preserves cancellation state for canceled list $outcome", async ({ listError }) => {
      const harness = createHarness({
        cancelState: { canceled: true, kind: "refresh", requestId: "request-1" },
        listError,
      });

      await harness.run();

      expect(harness.setCanceledPageList).toHaveBeenCalledWith(harness.cancelState);
      expect(harness.objectPage.status).toBe("Loading prefix.");
      expect(harness.api.updateTab).not.toHaveBeenCalled();
      expect(harness.setDialog).not.toHaveBeenCalled();
      expect(harness.finishPageListRequest).toHaveBeenCalledOnce();
    });
  });

  describe("tab persistence", () => {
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

    it.each([
      {
        scenario: "the active tab changed after persistence",
        createStaleHarness: () => {
          const harness = createHarness();
          harness.latestActiveTab
            .mockReturnValueOnce(harness.active)
            .mockReturnValueOnce(otherTab());
          return harness;
        },
      },
      {
        scenario: "persisted tab state no longer matches the startup source",
        createStaleHarness: () => {
          const next = snapshot([connection()]);
          const stalePersistedState = stateWithTab(next, otherTab());
          return createHarness({
            next,
            updateTab: vi.fn<StartupPrefixRunnerDependencies["api"]["updateTab"]>(
              async () => stalePersistedState,
            ),
          });
        },
      },
    ])("records stale status when $scenario", async ({ createStaleHarness }) => {
      const harness = createStaleHarness();

      await harness.run();

      expect(harness.api.updateTab).toHaveBeenCalledOnce();
      expect(harness.latestActiveTab).toHaveReturnedWith(harness.active);
      expect(harness.objectPage.status).toBe(STALE_ACTIVATION_STATUS);
      expect(harness.applyTabState).not.toHaveBeenCalled();
      expect(harness.finishPageListRequest).toHaveBeenCalledOnce();
    });

    it.each([
      {
        settlement: "resolves",
        settle: (
          persistence: ReturnType<typeof deferredPersistence>,
          harness: ReturnType<typeof createHarness>,
        ) => persistence.resolve(harness.persistedState),
      },
      {
        settlement: "rejects",
        settle: (persistence: ReturnType<typeof deferredPersistence>) =>
          persistence.reject(new Error("State store unavailable.")),
      },
    ])("preserves cancellation state when canceled persistence $settlement", async ({ settle }) => {
      const persistence = deferredPersistence();
      const harness = createHarness({
        updateTab: vi.fn<StartupPrefixRunnerDependencies["api"]["updateTab"]>(() => {
          persistence.started();
          return persistence.promise;
        }),
      });

      const run = harness.run();
      await persistence.waitUntilStarted;
      harness.cancelState.canceled = true;
      settle(persistence, harness);
      await run;

      expect(harness.setCanceledPageList).toHaveBeenCalledWith(harness.cancelState);
      expect(harness.applyTabState).not.toHaveBeenCalled();
      expect(harness.objectPage.status).toBe("End of prefix.");
      expect(harness.finishPageListRequest).toHaveBeenCalledOnce();
    });
  });
});
