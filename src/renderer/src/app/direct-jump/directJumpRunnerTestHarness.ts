import { vi } from "vitest";
import type { BuckyApi } from "../../../../preload/api.js";
import type { BrowseTabState } from "../../../../shared/types.js";
import type { ObjectPageUpdater } from "../../state/objectPageStore.js";
import { runDirectJumpFromTab } from "./directJumpRunner.js";
import { appState, bucketSwitchResult, objectPage, tab } from "./directJumpRunnerTestFixtures.js";
import type { DirectJump, UpdateTab } from "./directJumpRunnerTestTypes.js";
import type { DirectJumpRunnerDependencies } from "./directJumpTypes.js";

export function createHarness(
  options: {
    api?: Partial<Pick<BuckyApi, "directJump" | "updateTab">>;
    isCurrentDirectJumpRequest?: (requestId: number) => boolean;
    isRowSoftCeilingReached?: (loadedCount: number, isTruncated: boolean) => boolean;
    latestActiveTab?: () => BrowseTabState | undefined;
  } = {},
) {
  let page = objectPage();
  const api = {
    directJump: vi.fn<DirectJump>(async () => bucketSwitchResult()),
    updateTab: vi.fn<UpdateTab>(async (nextTab) => appState(nextTab)),
    ...options.api,
  };
  const beginDirectJumpRequest = vi.fn<() => number>(() => 1);
  const isCurrentDirectJumpRequest = vi.fn<(requestId: number) => boolean>(
    options.isCurrentDirectJumpRequest ?? (() => true),
  );
  const latestActiveTab = vi.fn<() => BrowseTabState | undefined>(
    options.latestActiveTab ?? (() => tab()),
  );
  const loadBucketsWithVisibleBucket = vi.fn<
    DirectJumpRunnerDependencies["loadBucketsWithVisibleBucket"]
  >(async () => undefined);
  const isRowSoftCeilingReached = vi.fn<(loadedCount: number, isTruncated: boolean) => boolean>(
    options.isRowSoftCeilingReached ?? (() => false),
  );
  const openRowSoftCeilingDialog = vi.fn<(loadedCount: number) => void>();
  const promptForRegionAdoption = vi.fn<DirectJumpRunnerDependencies["promptForRegionAdoption"]>(
    () => false,
  );
  const setObjectPage = vi.fn<(update: ObjectPageUpdater) => void>((update) => {
    page = typeof update === "function" ? update(page) : update;
  });
  const setOpeningBucket = vi.fn<DirectJumpRunnerDependencies["setOpeningBucket"]>();
  const updateVisibleBucketStatus =
    vi.fn<DirectJumpRunnerDependencies["updateVisibleBucketStatus"]>();
  const setFocusedRowId = vi.fn<(rowId: string | undefined) => void>();
  const setNavigationRowId = vi.fn<(rowId: string | undefined) => void>();

  async function run(path = "s3://logs/"): Promise<void> {
    await runDirectJumpFromTab(tab(), path, {}, {
      api,
      applyTabState: vi.fn<DirectJumpRunnerDependencies["applyTabState"]>(),
      cleanupActions: {
        clearInspectorDetails: vi.fn<() => void>(),
      },
      directJumpRequests: {
        beginDirectJumpRequest,
        isCurrentDirectJumpRequest,
      },
      focusActions: {
        setFocusedRowId,
        setNavigationRowId,
      },
      isRowSoftCeilingReached,
      latestActiveTab,
      loadBucketsWithVisibleBucket,
      loadObjectDetailsForLocation: vi.fn<
        DirectJumpRunnerDependencies["loadObjectDetailsForLocation"]
      >(async () => undefined),
      openRowSoftCeilingDialog,
      promptForRegionAdoption,
      setObjectPage,
      setOpeningBucket,
      setPreview: vi.fn<DirectJumpRunnerDependencies["setPreview"]>(),
      updateVisibleBucketStatus,
    } satisfies DirectJumpRunnerDependencies);
  }

  return {
    api,
    beginDirectJumpRequest,
    get page() {
      return page;
    },
    isCurrentDirectJumpRequest,
    isRowSoftCeilingReached,
    latestActiveTab,
    loadBucketsWithVisibleBucket,
    openRowSoftCeilingDialog,
    promptForRegionAdoption,
    run,
    setFocusedRowId,
    setNavigationRowId,
    setOpeningBucket,
    updateVisibleBucketStatus,
  };
}
