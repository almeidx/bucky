import { vi } from "vitest";
import type { BrowseTabState, HeadObjectDetails } from "../../../../../shared/types.js";
import type { ObjectDetailsUpdater } from "../../../state/objectDetailsStore.js";
import type { ObjectPageUpdater } from "../../../state/objectPageStore.js";
import type {
  ObjectDetailsRequestState,
  RequestUpdater,
} from "../../../state/requestLifecycleStore.js";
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
  let request: ObjectDetailsRequestState | undefined;
  let page = objectPage();
  const setInspector = vi.fn<(update: ObjectDetailsUpdater<HeadObjectDetails>) => void>();
  const setObjectPage = vi.fn<(update: ObjectPageUpdater) => void>((update) => {
    page = typeof update === "function" ? update(page) : update;
  });
  const setObjectDetailsRequest = vi.fn<
    (update: RequestUpdater<ObjectDetailsRequestState>) => void
  >((update) => {
    request = typeof update === "function" ? update(request) : update;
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
    setObjectDetailsRequest,
    setObjectPage,
    updateVisibleBucketStatus,
  });

  return {
    actions,
    get page() {
      return page;
    },
    get request() {
      return request;
    },
    headObject,
    setInspector,
    setObjectDetailsRequest,
    setObjectPage,
    updateVisibleBucketStatus,
  };
}
