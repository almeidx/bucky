import { describe, expect, it } from "vitest";
import { objectPage } from "./loadAllStateTestFixtures.js";
import {
  STALE_LOAD_ALL_STATUS,
  cancelingLoadAllObjectPage,
  loadAllCancelFailureObjectPage,
  loadingLoadAllObjectPage,
  staleLoadAllObjectPage,
} from "./loadAllStatusState.js";

describe("loadAllStatusState", () => {
  it("builds loading, canceling, cancel-failure, and stale page updates from the current page", () => {
    const page = objectPage({ loading: false, status: "Loaded first page." });

    expect(loadingLoadAllObjectPage(page)).toEqual({
      ...page,
      loading: true,
      status: "Loading all rows.",
    });
    expect(cancelingLoadAllObjectPage(page)).toEqual({
      ...page,
      status: "Canceling load all.",
    });
    expect(loadAllCancelFailureObjectPage(page, "Cancel load all", "IPC unavailable.")).toEqual({
      ...page,
      status: "Cancel load all failed: IPC unavailable.",
    });
    expect(staleLoadAllObjectPage({ ...page, loading: true })).toEqual({
      ...page,
      loading: false,
      status: STALE_LOAD_ALL_STATUS,
    });
  });
});
