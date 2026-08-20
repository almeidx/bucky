import { vi } from "vitest";
import type { BrowseTabState, RendererSnapshot } from "../../../../shared/types.js";
import type { DialogState, DialogStateUpdater } from "../../state/dialogStore.js";
import type { ObjectPageState, ObjectPageUpdater } from "../../state/objectPageStore.js";
import {
  createRegionAdoptionConfirmationActions,
  type RegionAdoptionActionRunnerOptions,
  type RegionAdoptionApi,
} from "./regionAdoptionActionRunner.js";
import { connection, rendererSnapshot } from "./regionAdoptionActionRunnerTestFixtures.js";

export type RememberBucketRegion = RegionAdoptionApi["rememberBucketRegion"];
export type JumpPathFromTab = RegionAdoptionActionRunnerOptions["jumpPathFromTab"];
export type RefreshPrefix = RegionAdoptionActionRunnerOptions["refreshPrefix"];

export function createHarness(
  options: {
    api?: Partial<RegionAdoptionApi>;
    dialog?: DialogState;
    latestActiveTab?: () => BrowseTabState | undefined;
    snapshot?: RendererSnapshot;
  } = {},
) {
  let dialog = options.dialog ?? ({ kind: "none" } satisfies DialogState);
  let page = objectPage();
  let snapshot = options.snapshot ?? rendererSnapshot([connection()]);
  const appliedSnapshots: RendererSnapshot[] = [];
  const api = {
    rememberBucketRegion: vi.fn<RememberBucketRegion>(async () =>
      rendererSnapshot([connection({ bucketRegions: { "example-backups": "eu-west-1" } })]),
    ),
    ...options.api,
  };
  const applyConfigSnapshot = vi.fn<(next: RendererSnapshot) => void>((next) => {
    snapshot = next;
    appliedSnapshots.push(next);
  });
  const latestActiveTab = vi.fn<() => BrowseTabState | undefined>(
    options.latestActiveTab ?? (() => snapshot.state.tabs[0]),
  );
  const jumpPathFromTab = vi.fn<JumpPathFromTab>(async () => undefined);
  const refreshPrefix = vi.fn<RefreshPrefix>(async () => undefined);
  const setDialog = vi.fn<(update: DialogStateUpdater) => void>((update) => {
    dialog = typeof update === "function" ? update(dialog) : update;
  });
  const setObjectPage = vi.fn<(update: ObjectPageUpdater) => void>((update) => {
    page = typeof update === "function" ? update(page) : update;
  });
  const actions = createRegionAdoptionConfirmationActions({
    api,
    latestDialog: () => dialog,
    applyConfigSnapshot,
    jumpPathFromTab,
    latestActiveTab,
    refreshPrefix,
    setDialog,
    setObjectPage,
  } satisfies RegionAdoptionActionRunnerOptions);

  return {
    actions,
    api,
    appliedSnapshots,
    get dialog() {
      return dialog;
    },
    jumpPathFromTab,
    get page() {
      return page;
    },
    refreshPrefix,
  };
}

function objectPage(): ObjectPageState {
  return {
    rows: [],
    isTruncated: false,
    loading: false,
    status: "Ready.",
    fullyLoaded: true,
  };
}
