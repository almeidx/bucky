import { describe, expect, it, vi } from "vitest";
import type { NormalizedError } from "../../../../shared/types.js";
import { STALE_LOAD_ALL_STATUS } from "./loadAllStatusState.js";
import type { ListPrefix } from "./loadAllActionRunnerHarness.js";
import { activeTab, objectPage, objectRow } from "./loadAllActionRunnerTestFixtures.js";
import { createLoadAllRunnerHarness } from "./loadAllRunnerTestHarness.js";
import type { LoadAllCancelState } from "../request-guards/requestGuards.js";

const inFlightPage = {
  rows: [objectRow("logs/a.txt")],
  continuationToken: "next",
  isTruncated: true,
};

function respondWithFinalPage(beforeResolving: () => void) {
  return vi.fn<ListPrefix>(async () => {
    beforeResolving();
    return {
      bucket: "example-backups",
      prefix: "logs/",
      rows: [objectRow("logs/b.txt")],
      continuationToken: undefined,
      isTruncated: false,
      loadedCount: 2,
      statusMessage: "Loaded 2 objects.",
    };
  });
}

describe("loadAllRunner", () => {
  it.each([
    {
      name: "the source is stale before starting requests",
      options: { latestActiveTab: () => activeTab({ prefix: "archive/" }) },
      expectedStatus: STALE_LOAD_ALL_STATUS,
    },
    {
      name: "a truncated page has no continuation token",
      options: {
        page: objectPage({ continuationToken: undefined, fullyLoaded: false, isTruncated: true }),
      },
      expectedStatus: "Ready.",
    },
  ])("does not start the request lifecycle when $name", async ({ options, expectedStatus }) => {
    const harness = createLoadAllRunnerHarness(options);

    const loaded = await harness.run();

    expect(loaded).toBe(false);
    expect(harness.loadAllRequests.beginLoadAllRequest).not.toHaveBeenCalled();
    expect(harness.api.listPrefix).not.toHaveBeenCalled();
    expect(harness.page.status).toBe(expectedStatus);
  });

  it("loads remaining pages into the object page and verifies the bucket", async () => {
    const harness = createLoadAllRunnerHarness();

    const loaded = await harness.run();

    expect(loaded).toBe(true);
    expect(harness.api.listPrefix).toHaveBeenCalledWith({
      connectionId: harness.connectionId,
      bucket: "example-backups",
      prefix: "logs/",
      continuationToken: "next",
      requestId: "load-all-page-1",
    });
    expect(harness.updateVisibleBucketStatus).toHaveBeenCalledWith("example-backups", "verified");
    expect(harness.loadAllRequests.finishLoadAllRequest).toHaveBeenCalledWith(
      expect.objectContaining({ requestId: "load-all-page-1" }),
    );
    expect(harness.page).toMatchObject({
      rows: [objectRow("logs/a.txt"), objectRow("logs/b.txt")],
      continuationToken: undefined,
      isTruncated: false,
      loading: false,
      status: "Loaded 2 objects.",
      fullyLoaded: true,
    });
  });

  it.each([
    {
      name: "cancellation is already requested",
      options: { initialCancelState: { canceled: true } },
      softCeilingCalls: [] as number[][],
      expectedPage: {
        ...inFlightPage,
        loading: false,
        status: "Load all canceled after 1 loaded.",
      },
    },
    {
      name: "the row soft ceiling is reached",
      options: { isRowSoftCeilingReached: () => true },
      softCeilingCalls: [[1]],
      expectedPage: {
        ...inFlightPage,
        loading: false,
        status: "Loaded 1 rows; row soft ceiling reached.",
        fullyLoaded: false,
      },
    },
    {
      name: "the load-all request is superseded",
      options: { isCurrentLoadAllRequest: () => false },
      softCeilingCalls: [] as number[][],
      expectedPage: { ...inFlightPage, loading: true, status: "Loading all rows." },
    },
  ])(
    "stops before requesting another page when $name",
    async ({ options, softCeilingCalls, expectedPage }) => {
      const harness = createLoadAllRunnerHarness(options);

      const loaded = await harness.run();

      expect(loaded).toBe(false);
      expect(harness.api.listPrefix).not.toHaveBeenCalled();
      expect(harness.openRowSoftCeilingDialog.mock.calls).toEqual(softCeilingCalls);
      expect(harness.page).toMatchObject(expectedPage);
    },
  );

  it("stops after merging a page when the row soft ceiling is reached", async () => {
    const harness = createLoadAllRunnerHarness({
      isRowSoftCeilingReached: (loadedCount) => loadedCount >= 2,
    });

    const loaded = await harness.run();

    expect(loaded).toBe(false);
    expect(harness.api.listPrefix).toHaveBeenCalledOnce();
    expect(harness.openRowSoftCeilingDialog).toHaveBeenCalledWith(2);
    expect(harness.updateVisibleBucketStatus).toHaveBeenCalledWith("example-backups", "verified");
    expect(harness.page).toMatchObject({
      rows: [objectRow("logs/a.txt"), objectRow("logs/b.txt")],
      continuationToken: undefined,
      isTruncated: false,
      loading: false,
      status: "Loaded 2 rows; row soft ceiling reached.",
      fullyLoaded: true,
    });
  });

  it.each([
    {
      name: "cancellation was requested mid-flight",
      createHarness: () => {
        let cancelState: LoadAllCancelState | undefined;
        return createLoadAllRunnerHarness({
          onBeginLoadAllRequest: (state) => {
            cancelState = state;
          },
          api: {
            listPrefix: respondWithFinalPage(() => {
              cancelState!.canceled = true;
            }),
          },
        });
      },
      expectedPage: {
        ...inFlightPage,
        loading: false,
        status: "Load all canceled after 1 loaded.",
      },
    },
    {
      name: "the load-all request was superseded mid-flight",
      createHarness: () => {
        let current = true;
        return createLoadAllRunnerHarness({
          isCurrentLoadAllRequest: () => current,
          api: {
            listPrefix: respondWithFinalPage(() => {
              current = false;
            }),
          },
        });
      },
      expectedPage: { ...inFlightPage, loading: true, status: "Loading all rows." },
    },
    {
      name: "the source went stale mid-flight",
      createHarness: () => {
        let currentActiveTab = activeTab();
        return createLoadAllRunnerHarness({
          latestActiveTab: () => currentActiveTab,
          api: {
            listPrefix: respondWithFinalPage(() => {
              currentActiveTab = activeTab({ prefix: "archive/" });
            }),
          },
        });
      },
      expectedPage: { ...inFlightPage, loading: false, status: STALE_LOAD_ALL_STATUS },
    },
  ])("ignores a late continuation response when $name", async ({ createHarness, expectedPage }) => {
    const harness = createHarness();

    const loaded = await harness.run();

    expect(loaded).toBe(false);
    expect(harness.updateVisibleBucketStatus).not.toHaveBeenCalled();
    expect(harness.page).toMatchObject(expectedPage);
  });

  it("preserves loaded rows and marks the visible bucket erroring when continuation loading fails", async () => {
    const normalized = {
      category: "network",
      title: "Provider offline",
      message: "The provider is offline.",
      hint: "Check the endpoint.",
    } satisfies NormalizedError;
    const harness = createLoadAllRunnerHarness({
      api: {
        listPrefix: vi.fn<ListPrefix>(async () => {
          throw normalized;
        }),
      },
    });

    const loaded = await harness.run();

    expect(loaded).toBe(false);
    expect(harness.updateVisibleBucketStatus).toHaveBeenCalledWith(
      "example-backups",
      "error",
      normalized,
    );
    expect(harness.page).toMatchObject({
      ...inFlightPage,
      loading: false,
      status: "The provider is offline.",
    });
  });
});
