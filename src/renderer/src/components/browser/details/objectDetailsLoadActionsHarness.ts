import { vi } from "vitest";
import type { BrowseTabState, HeadObjectDetails } from "../../../../../shared/types.js";
import type { ObjectDetailsUpdater } from "../../../state/objectDetailsStore.js";
import type { ObjectPageUpdater } from "../../../state/objectPageStore.js";
import { createObjectDetailsLoadActions } from "./objectDetailsLoadActions.js";
import {
  activeTabForSource,
  objectDetails,
  objectPage,
} from "./objectDetailsLoadActionsTestFixtures.js";
import type { HeadObject, UpdateVisibleBucketStatus } from "./objectDetailsLoadActionsTestTypes.js";

export function createHarness({
  activeTab = activeTabForSource(),
  headObject = vi.fn<HeadObject>(async () => objectDetails()),
  isCurrentObjectDetailsLoad = () => true,
}: {
  activeTab?: BrowseTabState;
  headObject?: HeadObject;
  isCurrentObjectDetailsLoad?: (requestId: number) => boolean;
} = {}) {
  let requestId = 0;
  let page = objectPage();
  const setInspector = vi.fn<(update: ObjectDetailsUpdater<HeadObjectDetails>) => void>();
  const setObjectPage = vi.fn<(update: ObjectPageUpdater) => void>((update) => {
    page = typeof update === "function" ? update(page) : update;
  });
  const updateVisibleBucketStatus = vi.fn<UpdateVisibleBucketStatus>();
  const actions = createObjectDetailsLoadActions({
    api: { headObject },
    latestActiveTab: () => activeTab,
    objectDetailsRequests: {
      beginObjectDetailsLoad: () => {
        requestId += 1;
        return requestId;
      },
      isCurrentObjectDetailsLoad,
    },
    setInspector,
    setObjectPage,
    updateVisibleBucketStatus,
  });

  return {
    actions,
    get page() {
      return page;
    },
    headObject,
    setInspector,
    setObjectPage,
    updateVisibleBucketStatus,
  };
}
